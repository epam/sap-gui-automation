// lib\rfc.js - logon and the traced RFC call. Evaluated by runner.js (defines the global RFC). JScript ES3, ASCII only.
// Every call a task makes goes through RFC.call: it is recorded in RFC.trace whatever the task does with the answer.

var RFC = {
    conn: null,
    funcs: null,
    trace: [],
    task: "",
    info: { sid: "?", host: "?", release: "?", db: "?", os: "?", client: "?", user: "?", language: "" }
};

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

function inputsText(inputs, opts) {
    var k, parts = [];
    for (k in inputs) { if (has(inputs, k)) { parts.push(k + "=" + inputs[k]); } }
    if (opts && opts.structures) { for (k in opts.structures) { if (has(opts.structures, k)) { parts.push(k + "={...}"); } } }
    if (opts && opts.tables) { for (k in opts.tables) { if (has(opts.tables, k)) { parts.push(k + "=[" + opts.tables[k].length + " row(s)]"); } } }
    return parts.length ? parts.join(", ") : "defaults";
}

// Returns "" when logged on, otherwise the reason.
RFC.logon = function () {
    var ctl, r;
    try { ctl = new ActiveXObject("SAP.LogonControl.1"); } catch (e) { return "SAP.LogonControl.1 cannot be created (is SAP GUI installed, and is this the 64-bit cscript?): " + msg(e); }
    RFC.conn = ctl.NewConnection();
    quiet(function () { RFC.conn.Language = "EN"; return true; });   // the dialog starts with English; the tool supports English only (checked after logon)
    say("Opening the SAP logon dialog (logon language EN) ...");
    if (!RFC.conn.Logon(0, false)) { return "logon cancelled or failed"; }
    RFC.funcs = new ActiveXObject("SAP.Functions");
    RFC.funcs.Connection = RFC.conn;
    r = RFC.call("system info", "RFC_SYSTEM_INFO", {});
    if (r.ok) {
        RFC.info.sid = r.field("RFCSI_EXPORT", "RFCSYSID");
        RFC.info.host = r.field("RFCSI_EXPORT", "RFCHOST");
        RFC.info.release = r.field("RFCSI_EXPORT", "RFCSAPRL");
        RFC.info.db = r.field("RFCSI_EXPORT", "RFCDBSYS");
        RFC.info.os = r.field("RFCSI_EXPORT", "RFCOPSYS");
    }
    RFC.info.client = norm(quiet(function () { return RFC.conn.Client; }).v);
    RFC.info.user = norm(quiet(function () { return RFC.conn.User; }).v);
    RFC.info.language = norm(quiet(function () { return RFC.conn.Language; }).v).toUpperCase();
    return "";
};

RFC.logoff = function () { try { RFC.conn.Logoff(); } catch (e) { } };

// label: short text for the trace; inputs: { NAME: value } scalar inputs;
// opts (optional): { structures: { STRUCT: { FIELD: value } }, tables: { TABLE: [ { FIELD: value } ] } }
// Returns the call record: ok, result (OK | EXCEPTION | ERROR), exception, error, ms, warns, problem(), count(table), names(table), rows(table), cell(table, i, col), value(name), field(structure, name).
RFC.call = function (label, fm, inputs, opts) {
    inputs = inputs || {};
    opts = opts || {};
    var rec = { no: RFC.trace.length + 1, task: RFC.task, label: label, fm: fm, inputs: inputsText(inputs, opts), result: "", exception: "", error: "", ms: 0, rowCounts: {}, warns: [], fn: null, tobjs: {}, cache: {} };
    var fn, key, sn, f, tn, i, r, tbl, rowsIn, back, cr, t0, list, j, it, prefix = RFC.task !== "" ? "[" + RFC.task + "] " : "";
    RFC.trace.push(rec);
    say(prefix + "call " + fm + "  [" + rec.inputs + "]");
    try {
        fn = RFC.funcs.Add(fm);
        for (key in inputs) {
            if (!has(inputs, key)) { continue; }
            fn.Exports(key).Value = inputs[key];
            back = norm(fn.Exports(key).Value).replace(/-/g, "");
            if (back !== String(inputs[key])) { rec.warns.push("input " + key + " sent [" + inputs[key] + "] reads back [" + back + "]"); }
        }
        if (opts.structures) {
            for (sn in opts.structures) {
                if (!has(opts.structures, sn)) { continue; }
                for (f in opts.structures[sn]) {
                    if (!has(opts.structures[sn], f)) { continue; }
                    fn.Exports(sn).Value(f) = opts.structures[sn][f];
                    back = norm(fn.Exports(sn).Value(f));
                    if (back !== String(opts.structures[sn][f])) { rec.warns.push("input " + sn + "-" + f + " sent [" + opts.structures[sn][f] + "] reads back [" + back + "]"); }
                }
            }
        }
        if (opts.tables) {
            for (tn in opts.tables) {
                if (!has(opts.tables, tn)) { continue; }
                tbl = fn.Tables(tn);
                rowsIn = opts.tables[tn];
                for (i = 0; i < rowsIn.length; i++) {
                    tbl.AppendRow();
                    r = tbl.RowCount;
                    for (f in rowsIn[i]) {
                        if (!has(rowsIn[i], f)) { continue; }
                        tbl.Value(r, f) = rowsIn[i][f];
                        back = norm(tbl.Value(r, f));
                        if (back !== String(rowsIn[i][f])) { rec.warns.push("input " + tn + " row " + r + " " + f + " sent [" + rowsIn[i][f] + "] reads back [" + back + "]"); }
                    }
                }
            }
        }
        t0 = new Date().getTime();
        cr = fn.Call();
        rec.ms = new Date().getTime() - t0;
        rec.fn = fn;
        if (cr) { rec.result = "OK"; } else { rec.result = "EXCEPTION"; rec.exception = String(fn.Exception); }
    } catch (e) {
        rec.result = "ERROR";
        rec.error = msg(e);
    }
    if (rec.result === "OK") {
        list = items(fn.Tables);
        for (j = 0; j < list.length; j++) {
            it = list[j];
            if (it === null) { continue; }
            rec.tobjs[String(it.Name)] = it;
            rec.rowCounts[String(it.Name)] = quiet(function () { return it.RowCount; }).v;
        }
    }

    rec.ok = (rec.result === "OK");
    rec.problem = function () { return rec.result === "EXCEPTION" ? "exception " + rec.exception : (rec.result === "ERROR" ? rec.error : ""); };
    rec.count = function (t) { return typeof rec.rowCounts[t] === "number" ? rec.rowCounts[t] : 0; };
    rec.names = function (t) {
        var o = rec.tobjs[t], n = [], c, cnt;
        if (!o) { return n; }
        cnt = quiet(function () { return o.ColumnCount; }).v;
        for (c = 1; c <= cnt; c++) { n.push(String(o.Columns.Item(c).Name)); }
        return n;
    };
    // all rows of a table as objects { COLUMN: text }; read from SAP on the first request and kept
    rec.rows = function (t) {
        var o = rec.tobjs[t], names, out = [], n, c, row, k;
        if (rec.cache[t]) { return rec.cache[t]; }
        if (!o) { return out; }
        names = rec.names(t);
        n = rec.count(t);
        for (k = 1; k <= n; k++) {
            row = {};
            for (c = 0; c < names.length; c++) { row[names[c]] = norm(o.Value(k, names[c])); }
            out.push(row);
        }
        rec.cache[t] = out;
        return out;
    };
    // one cell without reading the whole table (large results); i is 1-based
    rec.cell = function (t, i, col) {
        var o = rec.tobjs[t];
        if (!o) { return ""; }
        try { return norm(o.Value(i, col)); } catch (e) { return ""; }
    };
    rec.value = function (name) { var v = quiet(function () { return norm(rec.fn.Imports(name).Value); }); return v.ok ? v.v : ""; };
    rec.field = function (struct, name) { var v = quiet(function () { return norm(rec.fn.Imports(struct).Value(name)); }); return v.ok ? v.v : ""; };
    // for the raw data log (/raw): the first `limit` rows with all columns as arrays, and the scalar results as text lines
    rec.sample = function (t, limit) {
        var o = rec.tobjs[t], names = rec.names(t), out = [], n = Math.min(rec.count(t), limit), c, row, k;
        if (!o) { return { names: names, rows: out }; }
        for (k = 1; k <= n; k++) {
            row = [];
            for (c = 0; c < names.length; c++) { row.push(norm(o.Value(k, names[c]))); }
            out.push(row);
        }
        return { names: names, rows: out };
    };
    rec.scalars = function () {
        var list = rec.fn ? items(rec.fn.Imports) : [], out = [], j, it, cnt;
        for (j = 0; j < list.length; j++) {
            it = list[j];
            if (it === null) { continue; }
            cnt = quiet(function () { return it.ColumnCount; });
            if (cnt.ok && typeof cnt.v === "number" && cnt.v > 0) { out.push(String(it.Name) + " = (structure of " + cnt.v + " fields)"); }
            else { out.push(String(it.Name) + " = " + norm(quiet(function () { return it.Value; }).v)); }
        }
        return out;
    };

    say(prefix + "   " + rec.result + (rec.exception ? " " + rec.exception : "") + (rec.error ? " " + rec.error : "") + " in " + rec.ms + " ms" + (callCounts(rec) !== "" ? ", rows: " + callCounts(rec) : ""));
    return rec;
};

function callCounts(rec) {
    var k, parts = [];
    for (k in rec.rowCounts) { if (has(rec.rowCounts, k)) { parts.push(k + ":" + rec.rowCounts[k]); } }
    return parts.join(" ");
}

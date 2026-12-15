// content\sm13_update\run.js - SM13: update records in error. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                     a note for the report

// ---- helpers (the same block is in every task that needs it; tasks share no code) ----
function two(n) { return ("0" + n).slice(-2); }
function ymd(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }
function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

// "YYYY-MM-DD" and "HH:MM:SS" (as the engine writes dates and times) to a Date; null when either is missing
function fromText(date, time) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time || "00:00:00");
    if (!d || !t) { return null; }
    return new Date(parseInt(d[1], 10), parseInt(d[2], 10) - 1, parseInt(d[3], 10), parseInt(t[1], 10), parseInt(t[2], 10), parseInt(t[3], 10));
}

// The clock of the SAP system (it is not the clock of this PC). Returns { ok, now, problem }.
function systemNow(engine) {
    var r = engine.call("system time", "SUPA_GET_SYSTEM_DATE_TIME", {}), d, sd, st;
    if (!r.ok) { return { ok: false, problem: r.problem() }; }
    sd = r.value("SAPDATE");
    st = r.value("SAPTIME");
    d = fromText(sd, st);
    if (d === null) { return { ok: false, problem: "the system time could not be read (SAPDATE [" + sd + "], SAPTIME [" + st + "])" }; }
    return { ok: true, now: d };
}

// 00:00:00 of the day (days - 1) before the system day: "today and the days before it"
function windowStart(now, days) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 0, 0, 0); }

// Reads a table through RFC_READ_TABLE. fields: the columns to read (a short list keeps a row within the 512 characters of the function module);
// where: lines of the WHERE clause, each at most 72 characters and cut between words; cap: most rows. Returns { ok, problem, rows, answer, full }.
function readTable(engine, label, table, fields, where, cap) {
    var f = [], o = [], i, k, r, meta, data, rows = [], row, s;
    for (i = 0; i < fields.length; i++) { f.push({ FIELDNAME: fields[i] }); }
    for (i = 0; i < where.length; i++) { o.push({ TEXT: where[i] }); }
    r = engine.call(label, "RFC_READ_TABLE", { QUERY_TABLE: table, ROWCOUNT: cap }, { tables: { FIELDS: f, OPTIONS: o } });
    if (!r.ok) { return { ok: false, problem: r.problem() }; }
    meta = r.rows("FIELDS");
    data = r.rows("DATA");
    for (k = 0; k < data.length; k++) {
        s = data[k].WA;
        row = {};
        for (i = 0; i < meta.length; i++) { row[meta[i].FIELDNAME] = trim(s.substr(parseInt(meta[i].OFFSET, 10), parseInt(meta[i].LENGTH, 10))); }
        rows.push(row);
    }
    return { ok: true, rows: rows, answer: r, full: rows.length >= cap };
}
// ---- end of helpers ----

function run(engine, params) {
    var clock, from, errs, heads, i, headOf = {}, seen = {}, out = [], recent = 0, h, e, row, keys = 0, where;

    // STEP 1 - the window in system time.
    clock = systemNow(engine);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);

    // STEP 2 - table VBERROR (through RFC_READ_TABLE): the error entries, one row per failed update function. An empty table is the normal answer.
    errs = readTable(engine, "update errors", "VBERROR", ["VBKEY", "VBFUNC", "VBREPORT", "ARBGB", "MSGNR"], [], 5000);
    if (!errs.ok) { engine.result("ERROR", errs.problem); return; }
    if (errs.full) { engine.note("The error table reached the limit of 5000 rows; the count below is a lower bound."); }
    if (errs.rows.length === 0) { engine.emit("errors", [], { expected: 0, examined: 0 }); engine.result("OK", "no update records in error"); return; }

    // STEP 3 - table VBHDR: the headers of the update records of the window (user, transaction, date).
    where = ["VBDATE >= '" + ymd(from) + "000000'"];
    heads = readTable(engine, "update headers", "VBHDR", ["VBKEY", "VBUSR", "VBDATE", "VBTCODE", "VBREPORT", "VBNAME"], where, 20000);
    if (!heads.ok) { engine.result("ERROR", heads.problem); return; }
    for (i = 0; i < heads.rows.length; i++) { headOf[heads.rows[i].VBKEY] = heads.rows[i]; }

    // STEP 4 - one row per update record (a record can have several error entries: the first is shown, the number of entries is counted).
    for (i = 0; i < errs.rows.length; i++) {
        e = errs.rows[i];
        if (seen[e.VBKEY]) { continue; }
        seen[e.VBKEY] = 1;
        keys++;
        h = headOf[e.VBKEY];
        row = { KEY: e.VBKEY, RECENT: h ? "yes" : "", DATE: "", TIME: "", USER: "", TCODE: "", REPORT: e.VBREPORT, SERVER: "", FUNCTION: e.VBFUNC, MESSAGE: e.ARBGB + " " + e.MSGNR };
        if (h) {
            recent++;
            row.DATE = h.VBDATE.substring(0, 4) + "-" + h.VBDATE.substring(4, 6) + "-" + h.VBDATE.substring(6, 8);
            row.TIME = h.VBDATE.substring(8, 10) + ":" + h.VBDATE.substring(10, 12) + ":" + h.VBDATE.substring(12, 14);
            row.USER = h.VBUSR;
            row.TCODE = h.VBTCODE;
            row.REPORT = h.VBREPORT;
            row.SERVER = h.VBNAME;
        }
        out.push(row);
    }

    // STEP 5 - hand over the records and give the verdict. Rule: any error entry is a finding.
    engine.emit("errors", out, { expected: errs.rows.length, examined: errs.rows.length });
    engine.result("FINDINGS", keys + " update record(s) in error, " + recent + " of them from the last " + params.DAYS + " day(s)");
}

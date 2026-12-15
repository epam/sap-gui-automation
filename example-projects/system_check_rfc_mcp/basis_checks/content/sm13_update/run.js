// content\sm13_update\run.js - SM13: update records in error. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                     a note for the report

var RULE = "FINDINGS when table VBERROR has at least one entry (an update record in error), recent or not; OK when it is empty; ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "An update record is in error when table VBERROR has an entry for its key; this is how the monitor marks them. Inferred, not checked against SM13 on a system that has such records. | VBERROR has no date: an error entry whose header is older than the window is still a finding, only its date and user are not shown. | The window is applied to the date and time of the update header (VBDATE).";

// ---- the basis of the answer ----
// RULE (the VERDICT of task.js) and ASSUMPTIONS_TEXT (its ASSUMPTIONS) are written above by the assembler from task.js. The wrapper runs check(), puts the zone of the system
// clock behind the text of a status that has times, and hands the rule, the assumptions, the parameters in effect and the time basis over as the dataset "context", so the
// reader of the answer sees what was judged and by which limits.
function run(engine, params) {
    var ctx = { clock: null, extra: [] }, original = engine.result;
    engine.result = function (status, text) { original(status, status !== "ERROR" && ctx.clock ? text + " [times: " + ctx.clock.zone + "]" : text); };
    try { check(engine, params, ctx); } finally { engine.result = original; }
    emitContext(engine, params, ctx);
}

function emitContext(engine, params, ctx) {
    var rows = [{ ITEM: "Rule", VALUE: RULE }, { ITEM: "Assumptions and limits", VALUE: ASSUMPTIONS_TEXT }], k, i;
    for (k in params) { if (params.hasOwnProperty(k)) { rows.push({ ITEM: "Parameter " + k, VALUE: String(params[k]) }); } }
    rows.push({ ITEM: "Time basis", VALUE: ctx.clock ? ctx.clock.zone + "; system time at the run " + ctx.clock.stamp + (ctx.clock.raw !== "" ? "; RFCTZONE " + ctx.clock.raw : "") : "no system times in this result" });
    for (i = 0; i < ctx.extra.length; i++) { rows.push({ ITEM: ctx.extra[i][0], VALUE: ctx.extra[i][1] }); }
    engine.emit("context", rows, { expected: rows.length, examined: rows.length });
}
// ---- end of the basis of the answer ----
// ---- helpers: system time (the same block is in every task that needs it; tasks share no code) ----
function two(n) { return ("0" + n).slice(-2); }
function ymd(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }

// "YYYY-MM-DD" and "HH:MM:SS" (as the engine writes dates and times) to a Date; null when either is missing
function fromText(date, time) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time || "00:00:00");
    if (!d || !t) { return null; }
    return new Date(parseInt(d[1], 10), parseInt(d[2], 10) - 1, parseInt(d[3], 10), parseInt(t[1], 10), parseInt(t[2], 10), parseInt(t[3], 10));
}

// The zone of the system clock as a label. RFCTZONE is the difference to UTC in seconds as SY-TZONE gives it (positive = west of UTC). The times are not converted.
function zoneLabel(tz) {
    var s = parseInt(tz, 10), a;
    if (isNaN(s)) { return "system time (its zone was not returned)"; }
    a = Math.abs(s);
    return "system time, UTC" + (s > 0 ? "-" : "+") + two(Math.floor(a / 3600)) + ":" + two(Math.floor((a % 3600) / 60));
}

// The clock of the SAP system (it is not the clock of this PC) and its zone. Returns { ok, now, zone, problem }; ctx.clock is read by the wrapper that labels the answer.
function systemNow(engine, ctx) {
    var r = engine.call("system time", "SUPA_GET_SYSTEM_DATE_TIME", {}), z, d, sd, st, tz = "";
    if (!r.ok) { return { ok: false, problem: r.problem() }; }
    sd = r.value("SAPDATE");
    st = r.value("SAPTIME");
    d = fromText(sd, st);
    if (d === null) { return { ok: false, problem: "the system time could not be read (SAPDATE [" + sd + "], SAPTIME [" + st + "])" }; }
    z = engine.call("system zone", "RFC_SYSTEM_INFO", {});
    if (z.ok) { tz = z.field("RFCSI_EXPORT", "RFCTZONE"); }
    ctx.clock = { now: d, zone: zoneLabel(tz), stamp: sd + " " + st, raw: tz };
    return { ok: true, now: d, zone: ctx.clock.zone };
}

// 00:00:00 of the day (days - 1) before the system day: "today and the days before it"
function windowStart(now, days) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 0, 0, 0); }
// ---- end of helpers: system time ----
// ---- helpers: table read ----
function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

// Reads a table through RFC_READ_TABLE. fields: the columns to read (a short list keeps a row within the 512 characters of the function module);
// where: lines of the WHERE clause, each at most 72 characters and cut between words; cap: most rows. Returns { ok, exception, problem, rows, answer, full }.
function readTable(engine, label, table, fields, where, cap) {
    var f = [], o = [], i, k, r, meta, data, rows = [], row, s;
    for (i = 0; i < fields.length; i++) { f.push({ FIELDNAME: fields[i] }); }
    for (i = 0; i < where.length; i++) { o.push({ TEXT: where[i] }); }
    r = engine.call(label, "RFC_READ_TABLE", { QUERY_TABLE: table, ROWCOUNT: cap }, { tables: { FIELDS: f, OPTIONS: o } });
    if (!r.ok) { return { ok: false, exception: r.exception, problem: r.problem() }; }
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
// ---- end of helpers: table read ----

function check(engine, params, ctx) {
    var clock, from, errs, heads, i, headOf = {}, seen = {}, out = [], recent = 0, h, e, row, keys = 0, where;

    // STEP 1 - the window in system time.
    clock = systemNow(engine, ctx);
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

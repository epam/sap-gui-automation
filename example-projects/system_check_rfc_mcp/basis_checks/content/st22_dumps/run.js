// content\st22_dumps\run.js - ST22: are there ABAP short dumps in the last DAYS days? Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

var RULE = "FINDINGS when at least one short dump is in the window; OK when there is none (exception NO_DATA_FOUND counts as none); ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "The meaning of FIELD1..FIELD9 of the dump log is inferred from samples; the report notes the titles the system gives to the fields used here, so a mismatch shows. | Not available: the job name. The columns of the dump log that could hold it (FIELD6, FIELD10..FIELD12) and its ID columns (TRANS_ID, ROOT_CTX_ID, CONN_ID, CONN_COUNTER) were empty in every dump of a sample of 355 dumps, and the dump header gives no job name in its first 200 characters. They are left out of the result. | The termination point comes from table SNAP_BEG (first 200 characters of the header, as the table gives them) and is matched to a dump by date, time and user: two dumps of one user in the same second get the same point. | Whether the function reads the dumps of all application servers or only of the one connected to is not verified.";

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

// The header of a dump (SNAP_BEG-FLIST) is a list of items: two characters of name, three digits of length, the value. FC runtime error, AP program, AI include, AL line, XC exception class.
function parseFlist(s) {
    var items = {}, i = 0, n;
    while (i + 5 <= s.length && /^\d{3}$/.test(s.substring(i + 2, i + 5))) {
        n = parseInt(s.substring(i + 2, i + 5), 10);
        items[s.substring(i, i + 2)] = s.substring(i + 5, i + 5 + n);
        i += 5 + n;
    }
    return items;
}

function check(engine, params, ctx) {
    var clock, from, r, rows, i, g, groups = {}, parts = [], n, d, used = [1, 2, 3, 4, 5, 8, 9], snap, points = {}, h, key, user, out = [], row, item, matched = 0;

    // STEP 1 - the window in system time: today and the (DAYS - 1) days before. The function module takes whole days (00:00:00 to 23:59:59 by default).
    clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);
    engine.note("Window: " + ymd(from) + " to " + ymd(clock.now) + " (system time).");

    // STEP 2 - CALL /SDF/GET_DUMP_LOG: one row per short dump of the date range.
    //   inputs    DATE_FROM and DATE_TO from step 1
    //   reads     table ET_E2E_LOG (the dumps) and the structure ES_E2E_LOG_STRUCT_DESC (the titles of the generic columns FIELD1..FIELD12)
    //   exception NO_DATA_FOUND is the normal answer when there are no dumps, not an error
    r = engine.call("short dumps", "/SDF/GET_DUMP_LOG", { DATE_FROM: ymd(from), DATE_TO: ymd(clock.now) });
    if (r.exception === "NO_DATA_FOUND") { engine.result("OK", "no short dumps in the window"); return; }
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    rows = r.rows("ET_E2E_LOG");

    // STEP 3 - the titles the system gives to the columns used here, shown in the report so that a different meaning is noticed.
    for (n = 0; n < used.length; n++) {
        d = r.field("ES_E2E_LOG_STRUCT_DESC", "FIELD" + used[n]);
        if (d !== "") { parts.push("FIELD" + used[n] + " = " + d); }
    }
    engine.note(parts.length > 0 ? "Titles from the system: " + parts.join("; ") + "." : "The system returned no titles for the columns FIELD1..; their meaning is not verified.");

    // STEP 4 - the termination point: table SNAP_BEG (through RFC_READ_TABLE) holds the header of each dump; the first entry of a dump (SEQNO 000) is matched by date, time and user.
    //   A failure here is a note, not an error: the dumps are listed without the termination point.
    if (rows.length > 0) {
        snap = readTable(engine, "dump headers", "SNAP_BEG", ["DATUM", "UZEIT", "UNAME", "FLIST"], ["DATUM >= '" + ymd(from) + "' AND SEQNO = '000'"], 20000);
        if (!snap.ok) { engine.note("The dump headers could not be read (" + snap.problem + "); the termination point is empty."); }
        else {
            if (snap.full) { engine.note("The dump headers reached the limit of 20000 rows; some dumps have no termination point."); }
            for (i = 0; i < snap.rows.length; i++) { points[snap.rows[i].DATUM + snap.rows[i].UZEIT + snap.rows[i].UNAME] = parseFlist(snap.rows[i].FLIST); }
        }
    }

    // STEP 5 - one row per dump; the engine checks that the number of rows equals the number SAP returned.
    for (i = 0; i < rows.length; i++) {
        user = rows[i].E2E_USER.replace(/_\d{3}$/, "");
        key = rows[i].E2E_DATE.replace(/-/g, "") + rows[i].E2E_TIME.replace(/:/g, "") + user;
        h = points[key];
        item = "";
        if (h) { matched++; item = (h.AI || h.AP || "") + (h.AL ? " line " + h.AL : ""); }
        row = { DATE: rows[i].E2E_DATE, TIME: rows[i].E2E_TIME, USER: rows[i].E2E_USER, HOST: rows[i].E2E_HOST, RUNTIME_ERROR: rows[i].FIELD1, EXCEPTION: rows[i].FIELD2, COMPONENT: rows[i].FIELD3, PROGRAM: rows[i].FIELD4, PACKAGE: rows[i].FIELD5, TCODE: rows[i].FIELD8, TERMINATION_POINT: item, MESSAGE: rows[i].FIELD9 };
        out.push(row);
    }
    if (snap && snap.ok) { engine.note(matched + " of " + rows.length + " dump(s) matched to a dump header (termination point filled)."); }
    engine.emit("dumps", out, { source: r, table: "ET_E2E_LOG" });

    // STEP 6 - the verdict. Rule: any short dump in the window is a finding. The summary counts the dumps per runtime error.
    for (i = 0; i < out.length; i++) {
        g = out[i].RUNTIME_ERROR || "(no error name)";
        groups[g] = (groups[g] || 0) + 1;
    }
    parts = [];
    for (g in groups) { if (groups.hasOwnProperty(g)) { parts.push(g + " x" + groups[g]); } }

    if (out.length === 0) { engine.result("OK", "no short dumps in the window"); }
    else { engine.result("FINDINGS", out.length + " short dump(s): " + parts.join(", ")); }
}

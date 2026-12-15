// content\sm37_jobs\run.js - SM37: cancelled background jobs of the last DAYS days. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                     a note for the report

var RULE = "FINDINGS when at least one cancelled job is in the window; OK when there is none; ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "Status A in table TBTCO is a cancelled job. The job log is not read, so the reason is not shown. | A job belongs to the window when its end date or the date of its last change is in the window. | The list is limited to 5000 rows; a result of that size is reported as incomplete. | The reason a job was cancelled is not read: the job log is not read by this check, so the dataset has the job, the user and the times only. | The jobs started in the window are context for tracing a dump or an error to the job that ran at that time; they never change the status.";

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

// the status letter of a job in table TBTCO (the letters the system documents for the job status)
var STATUS_TEXT = { A: "cancelled", F: "finished", R: "active (running)", S: "released", Y: "ready", P: "scheduled" };

function dateOf(s) { return s.length === 8 && s !== "00000000" ? s.substring(0, 4) + "-" + s.substring(4, 6) + "-" + s.substring(6, 8) : ""; }
function timeOf(s) { return s.length === 6 && s !== "000000" ? s.substring(0, 2) + ":" + s.substring(2, 4) + ":" + s.substring(4, 6) : ""; }

function check(engine, params, ctx) {
    var clock, from, t, i, out = [], where, names = [], seen = {}, began, started = [], counts = {}, countList = [], rows = [], s;

    // STEP 1 - the window in system time.
    clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);
    engine.note("Window: from " + ymd(from) + " (system time).");

    // STEP 2 - table TBTCO (through RFC_READ_TABLE): status A = cancelled, ended or changed in the window.
    //   The WHERE clause is sent in lines of at most 72 characters, cut between words.
    where = ["STATUS = 'A' AND ( ENDDATE >= '" + ymd(from) + "'", "OR LASTCHDATE >= '" + ymd(from) + "' )"];
    t = readTable(engine, "cancelled jobs", "TBTCO", ["JOBNAME", "JOBCOUNT", "SDLUNAME", "STRTDATE", "STRTTIME", "ENDDATE", "ENDTIME", "LASTCHDATE"], where, 5000);
    if (!t.ok) { engine.result("ERROR", t.problem); return; }
    if (t.full) { engine.note("The answer reached the limit of 5000 rows; there are more cancelled jobs than listed."); }

    // STEP 3 - hand over every row; the summary names up to five different jobs.
    for (i = 0; i < t.rows.length; i++) {
        out.push({ JOBNAME: t.rows[i].JOBNAME, JOBCOUNT: t.rows[i].JOBCOUNT, USER: t.rows[i].SDLUNAME, START_DATE: dateOf(t.rows[i].STRTDATE), START_TIME: timeOf(t.rows[i].STRTTIME), END_DATE: dateOf(t.rows[i].ENDDATE), END_TIME: timeOf(t.rows[i].ENDTIME), CHANGED: dateOf(t.rows[i].LASTCHDATE) });
        if (!seen[t.rows[i].JOBNAME]) { seen[t.rows[i].JOBNAME] = 1; names.push(t.rows[i].JOBNAME); }
    }
    engine.emit("jobs", out, { source: t.answer, table: "DATA" });

    // STEP 4 - every job that started in the window, whatever its status, so that a reader can tie a dump or an error to the job that ran at that time (by start, end and user).
    //   This is context, not a finding: it does not change the status. Counts per status are the primary dataset, the list is a file.
    began = readTable(engine, "jobs started", "TBTCO", ["JOBNAME", "JOBCOUNT", "SDLUNAME", "STATUS", "STRTDATE", "STRTTIME", "ENDDATE", "ENDTIME"], ["STRTDATE >= '" + ymd(from) + "'"], 5000);
    if (!began.ok) { engine.note("The jobs started in the window could not be read (" + began.problem + "); only the cancelled jobs are listed."); }
    else {
        if (began.full) { engine.note("The jobs started reached the limit of 5000 rows; there are more than listed."); }
        for (i = 0; i < began.rows.length; i++) {
            s = began.rows[i];
            started.push({ JOBNAME: s.JOBNAME, JOBCOUNT: s.JOBCOUNT, USER: s.SDLUNAME, STATUS: s.STATUS, START_DATE: dateOf(s.STRTDATE), START_TIME: timeOf(s.STRTTIME), END_DATE: dateOf(s.ENDDATE), END_TIME: timeOf(s.ENDTIME) });
            if (!counts[s.STATUS]) { counts[s.STATUS] = 0; countList.push(s.STATUS); }
            counts[s.STATUS]++;
        }
        started.sort(function (a, b) { var x = a.START_DATE + " " + a.START_TIME, y = b.START_DATE + " " + b.START_TIME; return x < y ? -1 : (x > y ? 1 : 0); });
        countList.sort();
        for (i = 0; i < countList.length; i++) { rows.push({ STATUS: countList[i], MEANING: STATUS_TEXT[countList[i]] || "", JOBS: String(counts[countList[i]]) }); }
        engine.emit("status_counts", rows, { expected: began.rows.length, examined: began.rows.length });
        engine.emit("jobs_started", started, { source: began.answer, table: "DATA" });
    }

    // STEP 5 - the verdict. Rule: any cancelled job in the window is a finding.
    if (out.length === 0) { engine.result("OK", "no cancelled jobs in the window"); return; }
    engine.result("FINDINGS", out.length + (t.full ? "+" : "") + " cancelled job run(s) of " + names.length + " job(s): " + names.slice(0, 5).join(", ") + (names.length > 5 ? ", ..." : ""));
}

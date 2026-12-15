// content\sm37_jobs\run.js - SM37: cancelled background jobs of the last DAYS days. Called by the engine as run(engine, params).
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

function dateOf(s) { return s.length === 8 && s !== "00000000" ? s.substring(0, 4) + "-" + s.substring(4, 6) + "-" + s.substring(6, 8) : ""; }
function timeOf(s) { return s.length === 6 && s !== "000000" ? s.substring(0, 2) + ":" + s.substring(2, 4) + ":" + s.substring(4, 6) : ""; }

function run(engine, params) {
    var clock, from, t, i, out = [], where, names = [], seen = {};

    // STEP 1 - the window in system time.
    clock = systemNow(engine);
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

    // STEP 4 - the verdict. Rule: any cancelled job in the window is a finding.
    if (out.length === 0) { engine.result("OK", "no cancelled jobs in the window"); return; }
    engine.result("FINDINGS", out.length + (t.full ? "+" : "") + " cancelled job run(s) of " + names.length + " job(s): " + names.slice(0, 5).join(", ") + (names.length > 5 ? ", ..." : ""));
}

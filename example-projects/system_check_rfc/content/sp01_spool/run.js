// content\sp01_spool\run.js - SP01: spool requests in error created in the last DAYS days. Called by the engine as run(engine, params).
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

function stampOf(s) { return s.length >= 14 ? s.substring(0, 4) + "-" + s.substring(4, 6) + "-" + s.substring(6, 8) + " " + s.substring(8, 10) + ":" + s.substring(10, 12) + ":" + s.substring(12, 14) : s; }

function run(engine, params) {
    var clock, from, t, i, out = [], where, owners = {}, ownerList = [], parts = [], o;

    // STEP 1 - the window in system time.
    clock = systemNow(engine);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);
    engine.note("Window: requests created from " + ymd(from) + " (system time).");

    // STEP 2 - table TSP01 (through RFC_READ_TABLE): requests created in the window with an error counter or an error status.
    //   RQCRETIME is a text YYYYMMDDHHMMSS.. so it compares as text. The WHERE clause is sent in lines of at most 72 characters, cut between words.
    where = ["RQCRETIME >= '" + ymd(from) + "000000'", "AND ( RQPJSERR > 0 OR RQPJHERR > 0", "OR ( RQERROR <> '0' AND RQERROR <> ' ' ) )"];
    t = readTable(engine, "spool requests in error", "TSP01", ["RQIDENT", "RQCRETIME", "RQOWNER", "RQDEST", "RQTITLE", "RQPJSERR", "RQPJHERR", "RQERROR"], where, 5000);
    if (!t.ok) { engine.result("ERROR", t.problem); return; }
    if (t.full) { engine.note("The answer reached the limit of 5000 rows; there are more requests in error than listed."); }

    // STEP 3 - hand over every row; count per owner for the summary.
    for (i = 0; i < t.rows.length; i++) {
        out.push({ NUMBER: t.rows[i].RQIDENT, CREATED: stampOf(t.rows[i].RQCRETIME), OWNER: t.rows[i].RQOWNER, DEVICE: t.rows[i].RQDEST, TITLE: t.rows[i].RQTITLE, PROBLEMS: t.rows[i].RQPJSERR, ERRORS: t.rows[i].RQPJHERR, ERROR_FLAG: t.rows[i].RQERROR });
        o = t.rows[i].RQOWNER || "(none)";
        if (!owners[o]) { owners[o] = 0; ownerList.push(o); }
        owners[o]++;
    }
    engine.emit("requests", out, { source: t.answer, table: "DATA" });

    // STEP 4 - the verdict. Rule: any spool request in error in the window is a finding.
    if (out.length === 0) { engine.result("OK", "no spool requests in error in the window"); return; }
    ownerList.sort(function (a, b) { return owners[b] - owners[a]; });
    for (i = 0; i < ownerList.length && i < 3; i++) { parts.push(ownerList[i] + " x" + owners[ownerList[i]]); }
    engine.result("FINDINGS", out.length + (t.full ? "+" : "") + " spool request(s) in error; owners: " + parts.join(", "));
}

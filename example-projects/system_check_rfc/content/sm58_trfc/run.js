// content\sm58_trfc\run.js - SM58: tRFC calls in error in the last DAYS days. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                 a note for the report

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
    var clock, from, early, states = ["SYSFAIL", "CPICERR"], s, r, rows, i, when, row, out = [], returned = 0, counts = {}, parts = [];

    // STEP 1 - the window in system time; the request starts one day earlier because the time zone of the filter is not verified.
    clock = systemNow(engine);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    from = windowStart(clock.now, params.DAYS);
    early = new Date(from.getTime() - 24 * 3600 * 1000);
    engine.note("Window: from " + ymd(from) + " 00:00:00 system time (the request starts at " + ymd(early) + ").");

    for (s = 0; s < states.length; s++) {
        // STEP 2 - CALL /SDF/GPC_GET_TRFC_ERRORS once per state.
        //   inputs    IV_ARFCSTATE = the state of this round, IV_TIMESTAMP_FROM = the start of the request (YYYYMMDDHHMMSS)
        //   reads     table ET_ARFCSSTATE, one row per call in that state; EV_ERROR_MESSAGE is filled when the function module failed
        r = engine.call("tRFC " + states[s], "/SDF/GPC_GET_TRFC_ERRORS", { IV_ARFCSTATE: states[s], IV_TIMESTAMP_FROM: ymd(early) + "000000" });
        if (!r.ok) { engine.result("ERROR", r.problem()); return; }
        if (r.value("EV_ERROR_MESSAGE") !== "") { engine.result("ERROR", "the function module reported: " + r.value("EV_ERROR_MESSAGE")); return; }
        rows = r.rows("ET_ARFCSSTATE");
        returned += rows.length;

        // STEP 3 - apply the window to the date and time of each call (the rows are read now: the next round replaces this answer).
        for (i = 0; i < rows.length; i++) {
            when = fromText(rows[i].ARFCDATUM, rows[i].ARFCUZEIT);
            if (when !== null && when.getTime() < from.getTime()) { continue; }
            row = { STATE: rows[i].ARFCSTATE, DATE: rows[i].ARFCDATUM, TIME: rows[i].ARFCUZEIT, FUNCTION: rows[i].ARFCFNAM, DESTINATION: rows[i].ARFCDEST, USER: rows[i].ARFCUSER, TCODE: rows[i].ARFCTCODE, RETRIES: rows[i].ARFCRETRYS, HOST: rows[i].ARFCRHOST, MESSAGE: rows[i].ARFCMSG };
            out.push(row);
            counts[row.STATE] = (counts[row.STATE] || 0) + 1;
        }
    }

    // STEP 4 - hand over the calls in the window; the engine is told how many rows the system returned (some were outside the window).
    engine.emit("calls", out, { expected: returned, examined: returned });

    // STEP 5 - the verdict. Rule: any call in error in the window is a finding.
    if (out.length === 0) { engine.result("OK", "no tRFC calls in error in the window"); return; }
    for (s = 0; s < states.length; s++) { if (counts[states[s]]) { parts.push(states[s] + " x" + counts[states[s]]); } }
    engine.result("FINDINGS", out.length + " tRFC call(s) in error: " + parts.join(", "));
}

// content\sm12_locks\run.js - SM12: enqueue locks older than MIN_AGE_MIN minutes. Called by the engine as run(engine, params).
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
    var clock, r, rows, out = [], i, row, when, age, old = 0, unknown = 0, oldest = null;

    // STEP 1 - the clock of the system: the age of a lock is measured against it.
    clock = systemNow(engine);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }

    // STEP 2 - CALL ENQUEUE_READ: the whole lock table.
    //   inputs    GCLIENT, GNAME, GARG, GUNAME sent empty = no filter (the defaults would be the client and the user of the logon)
    //   reads     table ENQ, one row per lock; SUBRC <> 0 is an error of the call
    r = engine.call("locks", "ENQUEUE_READ", { GCLIENT: "", GNAME: "", GARG: "", GUNAME: "" });
    if (!r.ok) { engine.result("ERROR", r.problem()); return; }
    if (r.value("SUBRC") !== "0") { engine.result("ERROR", "ENQUEUE_READ returned SUBRC " + r.value("SUBRC")); return; }
    rows = r.rows("ENQ");

    // STEP 3 - the age of every lock; a lock without a date has an unknown age and is counted, not judged.
    for (i = 0; i < rows.length; i++) {
        when = fromText(rows[i].GTDATE, rows[i].GTTIME);
        age = when === null ? "" : Math.round((clock.now.getTime() - when.getTime()) / 60000);
        row = { TABLE: rows[i].GNAME, ARGUMENT: rows[i].GARG, MODE: rows[i].GMODE, CLIENT: rows[i].GCLIENT, USER: rows[i].GUNAME, TCODE: rows[i].GTCODE, HOST: rows[i].GTHOST, LOCKED_DATE: rows[i].GTDATE, LOCKED_TIME: rows[i].GTTIME, AGE_MIN: String(age), OLD: "" };
        if (age === "") { unknown++; }
        else if (age > params.MIN_AGE_MIN) {
            row.OLD = "yes";
            old++;
            if (oldest === null || age > oldest.age) { oldest = { age: age, row: row }; }
        }
        out.push(row);
    }
    if (unknown > 0) { engine.note(unknown + " lock(s) have no date and time; their age is unknown and they are not judged."); }

    // STEP 4 - hand over every lock, then the verdict. Rule: a lock older than MIN_AGE_MIN minutes is a finding.
    engine.emit("locks", out, { source: r, table: "ENQ" });
    if (old === 0) { engine.result("OK", rows.length + " lock(s), none older than " + params.MIN_AGE_MIN + " minute(s)"); return; }
    engine.result("FINDINGS", old + " of " + rows.length + " lock(s) older than " + params.MIN_AGE_MIN + " minute(s); oldest: " + oldest.row.TABLE + " of " + oldest.row.USER + ", " + oldest.age + " minute(s)");
}

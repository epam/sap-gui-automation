// content\opmodes\run.js - operation modes: undefined modes and gaps in the normal timetable. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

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
    var modes, tt, i, defined = {}, rows = [], modeRows = [], problems = [], normal = [], e, j, hhmmss;

    // STEP 1 - table TPFBA (through RFC_READ_TABLE): the defined operation modes.
    modes = readTable(engine, "operation modes", "TPFBA", ["BANAME", "TYPE", "TXT"], [], 1000);
    if (!modes.ok) { engine.result("ERROR", modes.problem); return; }
    for (i = 0; i < modes.rows.length; i++) {
        defined[modes.rows[i].BANAME] = 1;
        modeRows.push({ NAME: modes.rows[i].BANAME, TYPE: modes.rows[i].TYPE, DESCRIPTION: modes.rows[i].TXT });
    }

    // STEP 2 - table BTCOMSET (through RFC_READ_TABLE): the timetable, one row per entry.
    tt = readTable(engine, "timetable", "BTCOMSET", ["SETNAME", "STARTDATE", "STARTTIME", "ENDDATE", "ENDTIME", "MODENAME"], [], 5000);
    if (!tt.ok) { engine.result("ERROR", tt.problem); return; }

    // STEP 3 - undefined operation modes: an entry that names a mode which table TPFBA does not know.
    for (i = 0; i < tt.rows.length; i++) {
        e = tt.rows[i];
        rows.push({ SET: e.SETNAME, FROM_DATE: e.STARTDATE, FROM_TIME: e.STARTTIME, TO_DATE: e.ENDDATE, TO_TIME: e.ENDTIME, MODE: e.MODENAME, DEFINED: e.MODENAME === "" ? "" : (defined[e.MODENAME] ? "yes" : "no") });
        if (e.MODENAME !== "" && !defined[e.MODENAME]) { problems.push("operation mode " + e.MODENAME + " of set " + e.SETNAME + " is not defined"); }
        if (e.SETNAME === "%_NORMAL") { normal.push(e); }
    }

    // STEP 4 - gaps in the normal timetable. Sorted by start time: the first entry has to start at 00:00:00, and an entry with an end time has to be followed by one that starts at that time or earlier.
    if (normal.length === 0) { problems.push("no %_NORMAL entry: the system does not switch operation modes"); }
    else {
        normal.sort(function (a, b) { return a.STARTTIME < b.STARTTIME ? -1 : (a.STARTTIME > b.STARTTIME ? 1 : 0); });
        hhmmss = function (t) { return t.substring(0, 2) + ":" + t.substring(2, 4) + ":" + t.substring(4, 6); };
        if (normal[0].STARTTIME !== "000000" && normal[0].STARTTIME !== "") { problems.push("no operation mode from 00:00:00 to " + hhmmss(normal[0].STARTTIME)); }
        for (j = 0; j + 1 < normal.length; j++) {
            if (normal[j].ENDTIME !== "" && normal[j].ENDTIME !== "000000" && normal[j].ENDTIME < normal[j + 1].STARTTIME) { problems.push("no operation mode from " + hhmmss(normal[j].ENDTIME) + " to " + hhmmss(normal[j + 1].STARTTIME)); }
        }
    }

    // STEP 5 - hand over the datasets (every row read) and give the verdict. Rule: any problem found above is a finding.
    engine.emit("timetable", rows, { source: tt.answer, table: "DATA" });
    engine.emit("modes", modeRows, { source: modes.answer, table: "DATA" });
    if (problems.length === 0) { engine.result("OK", modeRows.length + " operation mode(s) defined, " + rows.length + " timetable entr" + (rows.length === 1 ? "y" : "ies") + ", no gaps and no undefined modes"); return; }
    engine.result("FINDINGS", problems.length + " problem(s): " + problems.slice(0, 3).join("; ") + (problems.length > 3 ? "; ..." : ""));
}

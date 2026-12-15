// content\opmodes\run.js - operation modes: undefined modes and gaps in the normal timetable. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found

var RULE = "FINDINGS when a timetable entry names an operation mode that is not defined, when there is no %_NORMAL timetable, or when it has a gap; OK otherwise; ERROR when a call fails.";
var ASSUMPTIONS_TEXT = "The layout of table BTCOMSET (a start time and an end time per entry, one set %_NORMAL for the normal timetable) is inferred from the one entry of the sandbox; an end time of 000000 is read as 'until the next entry'. | A gap is a time of the day without an operation mode: the first entry of %_NORMAL does not start at 00:00:00, or an entry ends before the next one starts. Exception sets are checked only for undefined operation modes. | A system without any %_NORMAL entry has no switching of operation modes at all; this is reported as a finding.";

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

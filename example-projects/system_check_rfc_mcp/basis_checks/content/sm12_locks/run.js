// content\sm12_locks\run.js - SM12: enqueue locks older than MIN_AGE_MIN minutes. Called by the engine as run(engine, params).
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), value(name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                 a note for the report

var RULE = "FINDINGS when at least one lock is older than MIN_AGE_MIN minutes; OK otherwise (locks that are younger, or no locks); ERROR when a call fails or the lock table reports an error.";
var ASSUMPTIONS_TEXT = "The filters of the function module are sent empty on purpose: its defaults would limit the answer to the client and the user of the logon. | The locks of the application server the check is connected to are the locks of the system (one enqueue server). | The age is computed from the date and time the lock table gives (GTDATE, GTTIME) and the clock of the system. | Some locks are permanent by design (for example bgRFC server registration and the timer daemon of the system) and show up as old; whether a lock is a problem is for a person to judge.";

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

function check(engine, params, ctx) {
    var clock, r, rows, out = [], i, row, when, age, old = 0, unknown = 0, oldest = null;

    // STEP 1 - the clock of the system: the age of a lock is measured against it.
    clock = systemNow(engine, ctx);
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

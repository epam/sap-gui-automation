// content\sm21_syslog\run.js - SM21: problem lines in the system log of every application server in the last HOURS hours. Called by the engine as run(engine, params).
//   params                            the task's parameters { NAME: value } (declared in task.js)
//   engine.call(label, fm, inputs)    calls a function module (traced by the engine); the answer has ok, exception, problem(), count(table), rows(table), cell(table, i, col), field(structure, name)
//   engine.emit(dataset, rows, meta)  hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)       OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text), engine.say(text)  a note for the report, a line for the console;   engine.session  { sid, host, client, user, release }

var RULE = "FINDINGS when at least one problem line is found; OK when none; ERROR when a call fails or a result reaches the 200000 line limit.";
var ASSUMPTIONS_TEXT = "A line counts as a problem when the first character of its type is not blank (blank = information such as logons, job changes, dump cleanup; a letter = problem class). This is inferred from samples and not verified: compare the number of problem lines with SM21 for the same window with the 'problems only' filter. | Counts are log lines. A message with a long text uses several lines (&a, &b, &c), so the number of messages is lower. | The function returns at most 200000 lines per call; a result of that size is treated as truncated and reported as an error. | Only the application servers returned by TH_SERVER_LIST (active servers) are read.";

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

function stamp(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); }
function fmtStamp(s) {
    return s.length >= 14 ? s.substring(0, 4) + "-" + s.substring(4, 6) + "-" + s.substring(6, 8) + " " + s.substring(8, 10) + ":" + s.substring(10, 12) + ":" + s.substring(12, 14) : s;
}

// RULE: a log line is a problem when the first character of its type is not blank. The type is the problem class (one character) plus
// the message ID (three characters); blank = information (logons, job changes, dump cleanup). Inferred from samples, see ASSUMPTIONS in task.js.
function isProblem(type) { return type !== "" && type.charAt(0) !== " "; }

// Groups the problem lines by instance and type: count, first and last time, up to five users, the text of the first line that has one. Biggest group first.
function groupLines(lines) {
    var groups = {}, order = [], out = [], i, line, key, g, p, users;
    for (i = 0; i < lines.length; i++) {
        line = lines[i];
        key = line.INSTANCE + "|" + line.TYPE;
        if (!groups.hasOwnProperty(key)) { groups[key] = { inst: line.INSTANCE, cls: line.TYPE.charAt(0), msg: line.TYPE.substring(1), n: 0, first: line.TIME, last: line.TIME, users: {}, example: "" }; order.push(key); }
        g = groups[key];
        g.n++;
        if (line.TIME < g.first) { g.first = line.TIME; }
        if (line.TIME > g.last) { g.last = line.TIME; }
        if (line.USER !== "") { g.users[line.USER] = 1; }
        if (g.example === "" && line.TEXT !== "") { g.example = line.TEXT; }
    }
    order.sort(function (a, b) { return groups[b].n - groups[a].n; });
    for (i = 0; i < order.length; i++) {
        g = groups[order[i]];
        users = [];
        for (p in g.users) { if (g.users.hasOwnProperty(p)) { users.push(p); } }
        out.push({ INSTANCE: g.inst, CLASS: g.cls, MSGID: g.msg, LINES: String(g.n), FIRST: g.first, LAST: g.last, USERS: users.slice(0, 5).join(", "), EXAMPLE: g.example });
    }
    return out;
}

function check(engine, params, ctx) {
    var srv, servers, i, inst, r, n, k, type, lines = [], notes = [], expected = 0, examined = 0;

    // STEP 1 - the window. The log is read in system time, so "now" is the clock of the system (SUPA_GET_SYSTEM_DATE_TIME), not of this PC.
    // The function module wants a timestamp YYYYMMDDHHMMSS plus two digits.
    var clock = systemNow(engine, ctx);
    if (!clock.ok) { engine.result("ERROR", clock.problem); return; }
    var from = new Date(clock.now.getTime() - params.HOURS * 3600000);
    var fromTs = ymd(from) + two(from.getHours()) + two(from.getMinutes()) + two(from.getSeconds()) + "00";
    engine.note("Window: from " + stamp(from) + " (system time) for the last " + params.HOURS + " hour(s).");

    // STEP 2 - CALL TH_SERVER_LIST: the application servers, because the system log is kept per server and has to be asked for each one.
    //   inputs    none (default: active servers only)
    //   reads     table LIST, column NAME = the instance name
    srv = engine.call("servers", "TH_SERVER_LIST", {});
    if (!srv.ok) { engine.result("ERROR", srv.problem()); return; }
    servers = srv.rows("LIST");
    if (servers.length === 0) { engine.result("ERROR", "TH_SERVER_LIST returned no application servers"); return; }

    for (i = 0; i < servers.length; i++) {
        inst = servers[i].NAME;

        // STEP 3 - CALL RSLG_READ_SLG once per server: the log lines from the start of the window to now.
        //   inputs    IM_INSTANCENAME = the server of this round, IM_FILTER_DATETIME_FROM = step 1 (no upper limit)
        //   reads     table T_SYSLOG_ENTRIES: SLGTYPE, SLGDATTIM, SLGUSER, SLGTC, SLGREPNA, SLGMAND, SLGDATA
        //   limit     at most 200000 lines per call; a result of that size may miss the newest lines and is reported as an error
        r = engine.call("system log " + inst, "RSLG_READ_SLG", { IM_INSTANCENAME: inst, IM_FILTER_DATETIME_FROM: fromTs });
        if (!r.ok) { notes.push(inst + ": " + r.problem()); continue; }
        n = r.count("T_SYSLOG_ENTRIES");
        expected += n;
        if (n >= 200000) { notes.push(inst + ": the answer reached the 200000 line limit, newer lines are probably missing; shorten HOURS"); }

        // STEP 4 - look at every line (only the type column first: reading all columns of tens of thousands of lines takes minutes), keep the problem lines with their fields.
        engine.say("reading " + n + " log line(s) of " + inst + " ...");
        for (k = 1; k <= n; k++) {
            if (k % 5000 === 0) { engine.say("... " + k + " of " + n + " lines, " + lines.length + " problem line(s) so far"); }
            type = r.cell("T_SYSLOG_ENTRIES", k, "SLGTYPE");
            examined++;
            if (!isProblem(type)) { continue; }
            lines.push({ INSTANCE: inst, TYPE: type, TIME: fmtStamp(r.cell("T_SYSLOG_ENTRIES", k, "SLGDATTIM")), USER: r.cell("T_SYSLOG_ENTRIES", k, "SLGUSER"), TCODE: r.cell("T_SYSLOG_ENTRIES", k, "SLGTC"), PROGRAM: r.cell("T_SYSLOG_ENTRIES", k, "SLGREPNA"), CLIENT: r.cell("T_SYSLOG_ENTRIES", k, "SLGMAND"), TEXT: r.cell("T_SYSLOG_ENTRIES", k, "SLGDATA") });
        }
    }

    // STEP 5 - hand over the datasets. The engine checks that the lines examined equal the lines SAP returned (expected, summed over the servers).
    var groupRows = groupLines(lines), top = [];
    for (i = 0; i < groupRows.length && i < 3; i++) { top.push(groupRows[i].MSGID + " x" + groupRows[i].LINES); }
    engine.emit("groups", groupRows, { expected: expected, examined: examined });
    engine.emit("problem_lines", lines, {});

    // STEP 6 - the verdict. A failed call or a truncated result makes the task ERROR; otherwise any problem line is a finding.
    if (notes.length > 0) { engine.result("ERROR", notes.join("; ")); return; }
    if (lines.length === 0) { engine.result("OK", "no problem lines among " + examined + " log lines"); return; }
    engine.result("FINDINGS", lines.length + " problem line(s) in " + groupRows.length + " message type(s) among " + examined + " log lines; most frequent: " + top.join(", "));
}

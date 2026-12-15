// content\inactive_objs\run.js - inactive repository objects. Called by the engine as run(engine, params).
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

function run(engine, params) {
    var t, i, out = [], users = {}, userList = [], u, parts = [], types = {}, typeList = [], p;

    // STEP 1 - table DWINACTIV (through RFC_READ_TABLE): one row per inactive object; the field list keeps a row well inside 512 characters.
    t = readTable(engine, "inactive objects", "DWINACTIV", ["OBJECT", "OBJ_NAME", "UNAME", "DELET_FLAG"], [], 20000);
    if (!t.ok) { engine.result("ERROR", t.problem); return; }
    if (t.full) { engine.note("The answer reached the limit of 20000 rows; there are more inactive objects than listed."); }

    // STEP 2 - hand over every row; count per user and per type for the summary.
    for (i = 0; i < t.rows.length; i++) {
        out.push({ TYPE: t.rows[i].OBJECT, NAME: t.rows[i].OBJ_NAME, USER: t.rows[i].UNAME, DELETE_FLAG: t.rows[i].DELET_FLAG });
        u = t.rows[i].UNAME || "(none)";
        if (!users[u]) { users[u] = 0; userList.push(u); }
        users[u]++;
        p = t.rows[i].OBJECT || "(none)";
        if (!types[p]) { types[p] = 0; typeList.push(p); }
        types[p]++;
    }
    engine.emit("objects", out, { source: t.answer, table: "DATA" });

    // STEP 3 - the verdict. Rule: any inactive object is a finding. The summary names the three users with the most objects.
    if (out.length === 0) { engine.result("OK", "no inactive objects"); return; }
    userList.sort(function (a, b) { return users[b] - users[a]; });
    for (i = 0; i < userList.length && i < 3; i++) { parts.push(userList[i] + " x" + users[userList[i]]); }
    engine.result("FINDINGS", out.length + (t.full ? "+" : "") + " inactive object(s) of " + userList.length + " user(s), " + typeList.length + " object type(s); most: " + parts.join(", "));
}

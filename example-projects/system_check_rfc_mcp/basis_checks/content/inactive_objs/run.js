// content\inactive_objs\run.js - inactive repository objects. Called by the engine as run(engine, params) (the wrapper below calls check).
//   engine.call(label, fm, inputs, opts)  calls a function module (traced by the engine)
//   engine.emit(dataset, rows, meta)      hands a dataset (declared in task.js) to the engine
//   engine.result(status, text)           OK | FINDINGS | NOT CHECKED | ERROR and one sentence of what was found
//   engine.note(text)                     a note for the report

var RULE = "FINDINGS when at least one inactive object is listed; OK when the table is empty; ERROR when the call fails. A failed lookup of package and date is a note, not an error.";
var ASSUMPTIONS_TEXT = "Table DWINACTIV lists the inactive objects of all users; it has no date, so the age of the inactive version is not known. The creation date comes from the object directory and is the date the object was created, not changed. | The types CLSD, CPUB, CPRO, CPRI, CINC, METH and CLAS are parts of a class and are collapsed under the class name; all other rows are one object each. | Package, creator and creation date are looked up in table TADIR by object name only (R3TR objects, 15 names per call, at most 60 calls); an object without an entry, or a name that is not a repository object name, has them empty. | The list of inactive rows is limited to 20000 rows; a result of that size is reported as incomplete.";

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

// Object types that are parts of a class: they are collapsed under the class name in "objects"; "parts" keeps every row as the system returned it.
var CLASS_PARTS = { CLSD: 1, CPUB: 1, CPRO: 1, CPRI: 1, CINC: 1, METH: 1, CLAS: 1 };
var NAMES_PER_CALL = 15;
var MAX_CALLS = 60;

function isoDate(s) { return s.length === 8 && s !== "00000000" ? s.substring(0, 4) + "-" + s.substring(4, 6) + "-" + s.substring(6, 8) : ""; }

// WHERE lines for one chunk of object names, each line at most 72 characters, cut between words.
function nameFilter(names) {
    var lines = ["PGMID = 'R3TR' AND ( OBJ_NAME = '" + names[0] + "'"], i;
    for (i = 1; i < names.length; i++) { lines.push("OR OBJ_NAME = '" + names[i] + "'"); }
    lines.push(")");
    return lines;
}

// Package, creator and creation date of the objects from table TADIR. Returns { found: { NAME: { package, author, created } }, calls, note }.
function lookUp(engine, names) {
    var found = {}, calls = 0, c, chunk, t, fields = ["OBJECT", "OBJ_NAME", "DEVCLASS", "AUTHOR", "CREATED_ON"], withDate = true, i, row, note = "";
    for (c = 0; c < names.length && calls < MAX_CALLS; c += NAMES_PER_CALL) {
        chunk = names.slice(c, c + NAMES_PER_CALL);
        t = readTable(engine, "object directory", "TADIR", fields, nameFilter(chunk), 5000);
        calls++;
        if (!t.ok && t.exception === "FIELD_NOT_VALID" && withDate) {
            withDate = false;
            fields = ["OBJECT", "OBJ_NAME", "DEVCLASS", "AUTHOR"];
            note = "TADIR has no field CREATED_ON on this system; the creation date is empty. ";
            c -= NAMES_PER_CALL;
            calls--;
            continue;
        }
        if (!t.ok) { return { found: found, calls: calls, note: note + "The object directory could not be read (" + t.problem + "); package and date are empty for the objects not looked up." }; }
        for (i = 0; i < t.rows.length; i++) {
            row = t.rows[i];
            if (!found[row.OBJ_NAME]) { found[row.OBJ_NAME] = { pack: row.DEVCLASS, author: row.AUTHOR, created: isoDate(row.CREATED_ON || "") }; }
        }
    }
    if (c < names.length) { note += "Only the first " + (MAX_CALLS * NAMES_PER_CALL) + " object names were looked up in the object directory. "; }
    return { found: found, calls: calls, note: note };
}

function check(engine, params, ctx) {
    var t, i, p, key, g, byKey = {}, order = [], objects = [], users = {}, userList = [], u, names = [], seenName = {}, look, rows = [], parts = [], found = 0, base, hit, pk, top = [];

    // STEP 1 - table DWINACTIV (through RFC_READ_TABLE): one row per inactive part; the field list keeps a row well inside 512 characters.
    t = readTable(engine, "inactive objects", "DWINACTIV", ["OBJECT", "OBJ_NAME", "UNAME", "DELET_FLAG"], [], 20000);
    if (!t.ok) { engine.result("ERROR", t.problem); return; }
    if (t.full) { engine.note("The answer reached the limit of 20000 rows; there are more inactive objects than listed."); }

    // STEP 2 - every row as returned (file only), and the rows grouped into objects: the parts of a class are collapsed under the class name.
    for (i = 0; i < t.rows.length; i++) {
        p = t.rows[i];
        parts.push({ TYPE: p.OBJECT, NAME: p.OBJ_NAME, USER: p.UNAME, DELETE_FLAG: p.DELET_FLAG });
        base = CLASS_PARTS[p.OBJECT] ? p.OBJ_NAME.split("=")[0] : p.OBJ_NAME;
        key = (CLASS_PARTS[p.OBJECT] ? "CLAS" : p.OBJECT) + "|" + base + "|" + p.UNAME;
        if (!byKey[key]) {
            byKey[key] = { TYPE: CLASS_PARTS[p.OBJECT] ? "CLAS" : p.OBJECT, NAME: base, USER: p.UNAME, PARTS: 0, types: {}, typeList: [], DELETE_FLAG: "" };
            order.push(key);
        }
        g = byKey[key];
        g.PARTS++;
        if (!g.types[p.OBJECT]) { g.types[p.OBJECT] = 1; g.typeList.push(p.OBJECT); }
        if (p.DELET_FLAG !== "") { g.DELETE_FLAG = p.DELET_FLAG; }
        if (!seenName[base] && base.indexOf("'") < 0) { seenName[base] = 1; names.push(base); }
    }

    // STEP 3 - package, creator and creation date from table TADIR, by object name. A failure is a note: the objects are listed without them.
    look = lookUp(engine, names);
    if (look.note !== "") { engine.note(look.note); }

    // STEP 4 - the objects with what the object directory said; counts per user.
    for (i = 0; i < order.length; i++) {
        g = byKey[order[i]];
        hit = look.found[g.NAME];
        if (hit) { found++; }
        objects.push({ TYPE: g.TYPE, NAME: g.NAME, USER: g.USER, PARTS: String(g.PARTS), PART_TYPES: g.typeList.join(" "), PACKAGE: hit ? hit.pack : "", CREATED_BY: hit ? hit.author : "", CREATED_ON: hit ? hit.created : "", DELETE_FLAG: g.DELETE_FLAG });
        u = g.USER || "(none)";
        if (!users[u]) { users[u] = { OBJECTS: 0, PARTS: 0, packs: {}, packList: [], oldest: "" }; userList.push(u); }
        users[u].OBJECTS++;
        users[u].PARTS += g.PARTS;
        pk = hit ? hit.pack : "";
        if (pk !== "" && !users[u].packs[pk]) { users[u].packs[pk] = 1; users[u].packList.push(pk); }
        if (hit && hit.created !== "" && (users[u].oldest === "" || hit.created < users[u].oldest)) { users[u].oldest = hit.created; }
    }
    userList.sort(function (a, b) { return users[b].OBJECTS - users[a].OBJECTS || (a < b ? -1 : 1); });
    for (i = 0; i < userList.length; i++) {
        rows.push({ USER: userList[i], OBJECTS: String(users[userList[i]].OBJECTS), PARTS: String(users[userList[i]].PARTS), PACKAGES: users[userList[i]].packList.slice(0, 5).join(", "), OLDEST_CREATED: users[userList[i]].oldest });
    }
    // the objects of the users with the most objects first
    objects.sort(function (a, b) {
        var ua = users[a.USER || "(none)"].OBJECTS, ub = users[b.USER || "(none)"].OBJECTS;
        return ub - ua || (a.USER < b.USER ? -1 : (a.USER > b.USER ? 1 : 0)) || (a.NAME < b.NAME ? -1 : (a.NAME > b.NAME ? 1 : 0));
    });
    ctx.extra.push(["Package, creator, creation date", "from TADIR by object name: " + found + " of " + order.length + " objects found, " + look.calls + " call(s); the date is the creation date, not the last change"]);

    // STEP 5 - hand over the datasets. The engine checks that the rows examined equal the rows the system returned.
    engine.emit("by_user", rows, { expected: t.rows.length, examined: t.rows.length });
    engine.emit("objects", objects, { expected: t.rows.length, examined: t.rows.length });
    engine.emit("parts", parts, { source: t.answer, table: "DATA" });

    // STEP 6 - the verdict. Rule: any inactive object is a finding. The summary names the three users with the most objects.
    if (objects.length === 0) { engine.result("OK", "no inactive objects"); return; }
    for (i = 0; i < userList.length && i < 3; i++) { top.push(userList[i] + " x" + users[userList[i]].OBJECTS); }
    engine.result("FINDINGS", objects.length + (t.full ? "+" : "") + " inactive object(s) in " + parts.length + " row(s) of " + userList.length + " user(s); most: " + top.join(", "));
}

// lib\checks.js - parameter layers and screen-dump assertions for runner.js.
// Loaded with eval(); it defines the global object CK. JScript/ES3, ASCII only. Do not run directly.
//
// 1. Parameter layers (lowest -> highest priority), built by runner.js:
//      config.js of the step (declaration + default)
//      < scenario PARAMS < step params                                 (content: scenario logic only, no system-specific values)
//      < system global.js < system <step>\config.js < system scenario.js   (system parameters: the values)
//      < command line KEY=VALUE
//    A layer overrides only keys the config.js already has (the value keeps the type of the config.js value). A config.js value that is
//    an array (OBJECTS: []) is a list: a layer may give an array or a comma-separated text (OBJECTS=a,b on the command line); in a
//    {PLACEHOLDER} a list is shown as its values joined by commas, and inside a regex assertion as an alternation (?:a|b|c) ("any of the values").
//    Keys a config.js does not have are still available as {PLACEHOLDER} values inside check assertions.
//
// 2. Assertions on a screen dump (the text written by lib\screen_capture.js). Every assertion is an object:
//      { contains: "text" }                         some line contains the text
//      { regex: "pattern", flags: "i" }             some line matches the regular expression
//      { row: ["a", "b"] }                          one line (grid row, field row ...) has a tab-separated cell equal to each of a and b
//      { field: "NAME", equals: "10" }              field (object Name or last Id segment) has exactly this text
//      { field: "NAME", contains: "10" }            field text contains this
//      { status: "S", text: "saved" }               status bar message type (S/W/E/A/I, "*" = any) and optional text
//      { gridRows: { DATUM: "{DATE_TODAY}" }, equals: 0, ifNoGrid: "zero" }
//                                                   number of ALV grid rows (all rows for {}, or only rows whose columns equal the values);
//                                                   equals / min / max; the count is always written to the log
//    Parameter values may be dynamic dates: "@today", "@yesterday", "@today-N" (N days back). Their format and time zone come from the system
//    parameters DATE_FORMAT (e.g. dd.mm.yyyy) and UTC_OFFSET (e.g. +3); without UTC_OFFSET the clock of this PC is used.
//    An explicit form is possible too: "@today:yyyymmdd", "@today:dd.mm.yyyy@utc+3".
//    Optional on every assertion: section (default CONTENT + SHELLS + SCREEN CONTEXT), ignoreCase: true, not: true,
//    partial: true (row only: cells match by substring), label.
//    Text values may contain {PARAMETER} placeholders, replaced from the effective parameters.

var CK = {};

CK.DEFAULT_SECTIONS = ["CONTENT", "SHELLS", "SCREEN CONTEXT"];


// ---------- small helpers ----------

CK.has = function (obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
};

CK.isArray = function (value) {
    return Object.prototype.toString.call(value) === "[object Array]";
};

CK.trim = function (text) {
    return String(text).replace(/^\s+|\s+$/g, "");
};

CK.shorten = function (text, max) {
    var t = String(text).replace(/\t/g, " | ");
    return t.length > max ? t.substring(0, max) + "..." : t;
};

CK.readUtf8 = function (path) {
    var stream = new ActiveXObject("ADODB.Stream");
    stream.Type = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.LoadFromFile(path);
    var text = stream.ReadText();
    stream.Close();
    return text;
};

// JavaScript string literal, ASCII only.
CK.jsString = function (value) {
    var s = String(value);
    var out = "\"";
    var i, c, code, hex;
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i);
        code = s.charCodeAt(i);
        if (c === "\\") { out += "\\\\"; }
        else if (c === "\"") { out += "\\\""; }
        else if (c === "\r") { out += "\\r"; }
        else if (c === "\n") { out += "\\n"; }
        else if (c === "\t") { out += "\\t"; }
        else if (code < 32 || code > 126) {
            hex = code.toString(16);
            while (hex.length < 4) { hex = "0" + hex; }
            out += "\\u" + hex;
        } else { out += c; }
    }
    return out + "\"";
};

CK.jsValue = function (value) {
    var parts = [];
    var i;
    if (CK.isArray(value)) {
        for (i = 0; i < value.length; i++) { parts.push(CK.jsString(value[i])); }
        return "[" + parts.join(", ") + "]";
    }
    if (typeof value === "number" || typeof value === "boolean") { return String(value); }
    return CK.jsString(value);
};


// ---------- parameter layers ----------

// Dynamic dates in parameter values: "@today", "@yesterday", "@today-N" (N whole days back, e.g. "@today-7"), optionally with
// an explicit format "@today:yyyymmdd" and UTC offset "@today-7:dd.mm.yyyy@utc+3". Without them opts.format (default dd.mm.yyyy)
// and opts.offset (hours; default = clock of this PC) are used - runner.js takes them from the environment parameters
// DATE_FORMAT and UTC_OFFSET. Any other value is returned unchanged.
CK.dynamicValue = function (value, now, opts) {
    var m = /^@(today|yesterday)(?:-(\d{1,3}))?(?::([dmy.\-\/]+))?(?:@utc([+\-]\d{1,2}))?$/.exec(String(value));
    if (!m) { return value; }
    if (m[1] === "yesterday" && m[2]) { throw new Error("\"" + value + "\": use @today-N for N days back (@yesterday takes no number)"); }
    opts = opts || {};
    var d = new Date(now.getTime());
    var daysBack = m[1] === "yesterday" ? 1 : (m[2] ? parseInt(m[2], 10) : 0);
    var format = m[3] || (opts.format ? String(opts.format) : "dd.mm.yyyy");
    var offset = m[4] || ((typeof opts.offset !== "undefined" && String(opts.offset) !== "") ? String(opts.offset) : "");
    var year, month, day, offsetHours;
    if (offset !== "") {
        offsetHours = parseInt(offset, 10);
        if (isNaN(offsetHours)) { throw new Error("UTC_OFFSET must be a whole number of hours, got \"" + offset + "\""); }
        d = new Date(now.getTime() + offsetHours * 3600000 - daysBack * 86400000);
        year = d.getUTCFullYear(); month = d.getUTCMonth() + 1; day = d.getUTCDate();
    } else {
        d.setDate(d.getDate() - daysBack);
        year = d.getFullYear(); month = d.getMonth() + 1; day = d.getDate();
    }
    return format.replace(/yyyy/, String(year)).replace(/mm/, (month < 10 ? "0" : "") + month).replace(/dd/, (day < 10 ? "0" : "") + day);
};

// Value converted to the type of the config.js value (CONNECTION_INDEX stays a number even when given on the command line).
CK.coerce = function (value, sample, key) {
    if (CK.isArray(sample)) {
        if (CK.isArray(value)) { return value.slice(0); }
        var items = String(value).split(",");
        var list = [];
        var n;
        for (n = 0; n < items.length; n++) { if (CK.trim(items[n]) !== "") { list.push(CK.trim(items[n])); } }
        return list;
    }
    if (typeof sample === "number") {
        var n = Number(value);
        if (isNaN(n)) { throw new Error("parameter " + key + " must be a number, got \"" + value + "\""); }
        return n;
    }
    if (typeof sample === "boolean") {
        return value === true || String(value).toLowerCase() === "true";
    }
    return String(value);
};

// Value of key in the highest-priority layer that has it, else in base, else undefined.
CK.layerValue = function (key, base, layers) {
    var i;
    for (i = layers.length - 1; i >= 0; i--) {
        if (CK.has(layers[i].values, key)) { return layers[i].values[key]; }
    }
    return CK.has(base, key) ? base[key] : undefined;
};

// base = CONFIG object of a config.js; layers = [{ source: "system global.js", values: {...}, declaredOnly: false }, ...] lowest priority first.
// declaredOnly: true = every key of that layer should be declared in the config.js (undeclared keys are reported in "unknown").
// Returns { base, config, sources, order, lookup, unknown }:
//   config  = base with the overridden values
//   sources = KEY -> where the final value comes from
//   order   = keys in config.js order
//   lookup  = config + keys that only exist in a layer (for {PLACEHOLDER} replacement)
//   unknown = ["<source>: KEY", ...] for declaredOnly layers
CK.mergeParams = function (base, layers) {
    var config = {};
    var sources = {};
    var order = [];
    var extra = {};
    var lookup = {};
    var unknown = [];
    var key, i, values, layer;
    var dateOpts = { format: CK.layerValue("DATE_FORMAT", base, layers), offset: CK.layerValue("UTC_OFFSET", base, layers) };

    for (key in base) {
        if (CK.has(base, key)) {
            config[key] = base[key];
            sources[key] = "config.js";
            order.push(key);
        }
    }
    var now = new Date();
    for (i = 0; i < layers.length; i++) {
        layer = layers[i];
        values = layer.values;
        for (key in values) {
            if (!CK.has(values, key)) { continue; }
            if (CK.has(config, key)) {
                config[key] = CK.coerce(CK.isArray(values[key]) ? values[key] : CK.dynamicValue(values[key], now, dateOpts), base[key], key);
                sources[key] = layer.source;
            } else {
                extra[key] = CK.isArray(values[key]) ? values[key].slice(0) : String(CK.dynamicValue(values[key], now, dateOpts));
                if (layer.declaredOnly) { unknown.push(layer.source + ": " + key); }
            }
        }
    }
    for (key in extra) { if (CK.has(extra, key)) { lookup[key] = extra[key]; } }
    for (key in config) { if (CK.has(config, key)) { lookup[key] = CK.isArray(config[key]) ? config[key].slice(0) : config[key]; } }
    return { base: base, config: config, sources: sources, order: order, lookup: lookup, unknown: unknown };
};

// b's keys win over a's. Returns a new object.
CK.overlay = function (a, b) {
    var out = {};
    var key;
    for (key in a) { if (CK.has(a, key)) { out[key] = a[key]; } }
    for (key in b) { if (CK.has(b, key)) { out[key] = b[key]; } }
    return out;
};

// Text of an effective config file ("var CONFIG = {...};") with the origin of every value as a comment.
CK.effectiveConfigText = function (title, merged) {
    var lines = ["// Effective parameters of " + title + " - written by runner.js for this run, do not edit.", "var CONFIG = {"];
    var i, key, comma;
    for (i = 0; i < merged.order.length; i++) {
        key = merged.order[i];
        comma = (i < merged.order.length - 1) ? "," : "";
        lines.push("    " + key + ": " + CK.jsValue(merged.config[key]) + comma + "   // " + merged.sources[key]);
    }
    lines.push("};");
    return lines.join("\r\n") + "\r\n";
};


// ---------- placeholders ----------

// Names of all {PLACEHOLDERS} used anywhere in an expect list (strings at any depth).
CK.expectPlaceholders = function (expectList) {
    var seen = {};
    var list = [];
    function scan(v) {
        var key, m, re;
        if (typeof v === "string") {
            re = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;
            while ((m = re.exec(v)) !== null) {
                if (!CK.has(seen, m[1])) { seen[m[1]] = 1; list.push(m[1]); }
            }
        } else if (v !== null && typeof v === "object") {
            for (key in v) { if (CK.has(v, key)) { scan(v[key]); } }
        }
    }
    scan(expectList);
    return list;
};

CK.escapeRegex = function (s) {
    return String(s).replace(/[\\\^$.*+?()\[\]{}|]/g, "\\$&");
};

// Replaces {NAME} with the parameter value; throws for an unknown name. escapeRegex: value is escaped for use inside a regular expression.
// A list value (an array: a step's input list, or OBJECTS: [] in config.js) is its values joined by commas; inside a regular expression
// (escapeRegex) it is an alternation "any of the values", (?:a|b|c), each value escaped; an empty list matches nothing.
// A placeholder name starts with a letter, so regex quantifiers like {2} are left alone.
CK.subst = function (text, lookup, escapeRegex) {
    var missing = [];
    var out = String(text).replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, function (match, name) {
        if (!CK.has(lookup, name)) { missing.push(name); return match; }
        var v = lookup[name], alt = [], n;
        if (CK.isArray(v)) {
            if (!escapeRegex) { return v.join(","); }
            if (v.length === 0) { return "(?!)"; }   // "any of nothing" matches nothing; an empty group (?:) would match everything
            for (n = 0; n < v.length; n++) { alt.push(CK.escapeRegex(v[n])); }
            return "(?:" + alt.join("|") + ")";
        }
        return escapeRegex ? CK.escapeRegex(v) : String(v);
    });
    if (missing.length > 0) { throw new Error("VALUE MISSING for {" + missing.join("}, {") + "}: not a finding. Give the value a default in the step's config.js, or set it in system_parameters\\<SID>\\global.js (a system-specific value)"); }
    return out;
};


// ---------- dump parsing ----------

// Dump text -> [{ name: "CONTENT", lines: [...] }, ...]; lines before the first section header are ignored.
CK.parseDump = function (text) {
    var sections = [];
    var current = null;
    var all = String(text).split(/\r?\n/);
    var i, m;
    for (i = 0; i < all.length; i++) {
        m = /^=== (.+?) \[[^\]]*\] ===$/.exec(all[i]);
        if (m) {
            current = { name: m[1], lines: [] };
            sections.push(current);
        } else if (current !== null && all[i] !== "") {
            current.lines.push(all[i]);
        }
    }
    return sections;
};

// Lines of the named sections (all if names is empty). Returns null when a named section does not exist.
CK.sectionLines = function (sections, names) {
    var lines = [];
    var i, j, found, wanted;
    for (i = 0; i < names.length; i++) {
        wanted = String(names[i]).toUpperCase();
        found = false;
        for (j = 0; j < sections.length; j++) {
            if (sections[j].name.toUpperCase() === wanted) {
                lines = lines.concat(sections[j].lines);
                found = true;
            }
        }
        if (!found && names.length === 1) { return null; }
    }
    return lines;
};

CK.cells = function (line) {
    var parts = line.split("\t");
    var i;
    for (i = 0; i < parts.length; i++) { parts[i] = CK.trim(parts[i]); }
    return parts;
};


// ---------- assertions ----------

CK.same = function (a, b, ignoreCase) {
    return ignoreCase ? String(a).toLowerCase() === String(b).toLowerCase() : String(a) === String(b);
};

CK.includes = function (text, part, ignoreCase) {
    return ignoreCase ? String(text).toLowerCase().indexOf(String(part).toLowerCase()) >= 0 : String(text).indexOf(String(part)) >= 0;
};

// Grids in the SHELLS section: [{ header, columns: [names], rows: [[cells]] }]. Data rows start with a row number.
CK.parseGrids = function (sections) {
    var grids = [];
    var lines = CK.sectionLines(sections, ["SHELLS"]) || [];
    var current = null;
    var i, cells;
    for (i = 0; i < lines.length; i++) {
        if (lines[i].substring(0, 1) === "[") {
            current = lines[i].substring(0, 6) === "[GRID]" ? { header: lines[i], columns: [], rows: [] } : null;
            if (current !== null) { grids.push(current); }
        } else if (current !== null) {
            cells = lines[i].split("\t");
            if (cells[0] === "row") { current.columns = cells.slice(1); }
            else if (/^\d+$/.test(cells[0])) { current.rows.push(cells.slice(1)); }
        }
    }
    return grids;
};

CK.assertionKind = function (a) {
    if (CK.has(a, "gridRows")) { return "gridRows"; }
    if (CK.has(a, "field")) { return "field"; }
    if (CK.has(a, "status")) { return "status"; }
    if (CK.has(a, "row")) { return "row"; }
    if (CK.has(a, "regex")) { return "regex"; }
    if (CK.has(a, "contains")) { return "contains"; }
    return "";
};

// Returns "" if the expect list is well-formed, otherwise a message. Used before anything is executed.
CK.validateExpect = function (expectList) {
    var i, a, kind;
    if (!CK.isArray(expectList) || expectList.length === 0) { return "expect must be a non-empty array"; }
    for (i = 0; i < expectList.length; i++) {
        a = expectList[i];
        if (a === null || typeof a !== "object") { return "expect[" + i + "] is not an object"; }
        kind = CK.assertionKind(a);
        if (kind === "") { return "expect[" + i + "] needs one of: contains, regex, row, field, status, gridRows"; }
        if (kind === "gridRows") {
            if (a.gridRows === null || typeof a.gridRows !== "object") { return "expect[" + i + "].gridRows must be an object (column: value, or {} for all rows)"; }
            if (!CK.has(a, "equals") && !CK.has(a, "min") && !CK.has(a, "max")) { return "expect[" + i + "] gridRows needs equals, min or max"; }
        }
        if (kind === "row" && (!CK.isArray(a.row) || a.row.length === 0)) { return "expect[" + i + "].row must be a non-empty array"; }
        if (kind === "field" && !CK.has(a, "equals") && !CK.has(a, "contains")) { return "expect[" + i + "] field needs equals or contains"; }
        if (kind === "regex") {
            try { new RegExp(String(a.regex).replace(/\{[A-Za-z0-9_]+\}/g, "x"), a.flags || ""); } catch (e) { return "expect[" + i + "].regex is not a valid expression: " + e.message; }
        }
    }
    return "";
};

// Finds the first line for which test(line) returns text; returns { found: bool, detail: string }.
CK.firstMatch = function (lines, test) {
    var i, r;
    for (i = 0; i < lines.length; i++) {
        r = test(lines[i]);
        if (r !== null) { return { found: true, detail: r }; }
    }
    return { found: false, detail: "" };
};

// Number of grid rows (optionally only rows whose columns equal the given values) compared with equals / min / max.
// The count is always written to the detail, whether the assertion passes or fails.
// ifNoGrid: "zero" = a screen without any grid counts as 0 rows (the transaction shows only a status message when the result is empty).
CK.evalGridRows = function (sections, a, lookup, ic) {
    var grids = CK.parseGrids(sections);
    var where = [];
    var key, i, g, c, r, hit, col, total = 0, count = 0, used = 0, incomplete = false;
    var wantText = [];

    for (key in a.gridRows) {
        if (CK.has(a.gridRows, key)) {
            where.push({ column: key, value: CK.subst(a.gridRows[key], lookup, false) });
            wantText.push(key + "=" + where[where.length - 1].value);
        }
    }
    var cond = [];
    if (CK.has(a, "equals")) { cond.push("= " + a.equals); }
    if (CK.has(a, "min")) { cond.push(">= " + a.min); }
    if (CK.has(a, "max")) { cond.push("<= " + a.max); }
    var desc = (a.label ? CK.subst(a.label, lookup, false) : "grid rows") +(wantText.length ? " where " + wantText.join(", ") : "") + " (expected " + cond.join(" and ") + ")";

    for (i = 0; i < grids.length; i++) {
        g = grids[i];
        col = {};
        for (c = 0; c < g.columns.length; c++) { col[g.columns[c]] = c; }
        hit = true;
        for (c = 0; c < where.length; c++) { if (!CK.has(col, where[c].column)) { hit = false; } }
        if (!hit) { continue; }
        used++;
        if (/complete=no/.test(g.header)) { incomplete = true; }
        total += g.rows.length;
        for (r = 0; r < g.rows.length; r++) {
            hit = true;
            for (c = 0; c < where.length; c++) {
                if (!CK.same(CK.trim(g.rows[r][col[where[c].column]] || ""), where[c].value, ic)) { hit = false; break; }
            }
            if (hit) { count++; }
        }
    }

    var detail;
    if (used === 0) {
        if (a.ifNoGrid !== "zero") { return { ok: false, desc: desc, detail: "no grid with the needed columns on the screen" }; }
        detail = "0 rows (no grid on the screen)";
    } else {
        detail = count + " rows" + (wantText.length ? " (grid total " + total + ")" : "");
        if (incomplete) { return { ok: false, desc: desc, detail: detail + "; grid was not captured completely" }; }
    }
    var ok = true;
    if (CK.has(a, "equals") && count !== Number(a.equals)) { ok = false; }
    if (CK.has(a, "min") && count < Number(a.min)) { ok = false; }
    if (CK.has(a, "max") && count > Number(a.max)) { ok = false; }
    if (a.not === true) { ok = !ok; desc = "NOT " + desc; }
    return { ok: ok, desc: desc, detail: detail, value: count + " rows" };
};

// One assertion -> { ok, desc, detail }. ok already includes "not".
CK.evalOne = function (sections, a, lookup) {
    var kind = CK.assertionKind(a);
    var ic = (a.ignoreCase === true);
    var names = CK.has(a, "section") ? [a.section] : CK.DEFAULT_SECTIONS;
    var lines = CK.sectionLines(sections, names);
    var desc = kind;
    var res, needle, needles, i, expected, pattern, re, wantType, wantText;

    if (lines === null) { return { ok: false, desc: desc, detail: "section " + a.section + " not found in the dump" }; }

    if (kind === "gridRows") {
        return CK.evalGridRows(sections, a, lookup, ic);
    }

    if (kind === "contains") {
        needle = CK.subst(a.contains, lookup, false);
        desc = "contains \"" + needle + "\"";
        res = CK.firstMatch(lines, function (line) { return CK.includes(line, needle, ic) ? CK.shorten(line, 140) : null; });
    } else if (kind === "regex") {
        pattern = CK.subst(a.regex, lookup, true);
        desc = "regex /" + pattern + "/" + (a.flags || (ic ? "i" : ""));
        re = new RegExp(pattern, a.flags || (ic ? "i" : ""));
        res = CK.firstMatch(lines, function (line) { return re.test(line) ? CK.shorten(line, 140) : null; });
    } else if (kind === "row") {
        needles = [];
        for (i = 0; i < a.row.length; i++) { needles.push(CK.subst(a.row[i], lookup, false)); }
        desc = "row [" + needles.join(", ") + "]" + (a.partial === true ? " (partial)" : "");
        res = CK.firstMatch(lines, function (line) {
            var cells = CK.cells(line);
            var n, c, hit;
            for (n = 0; n < needles.length; n++) {
                hit = false;
                for (c = 0; c < cells.length; c++) {
                    if (a.partial === true ? CK.includes(cells[c], needles[n], ic) : CK.same(cells[c], needles[n], ic)) { hit = true; break; }
                }
                if (!hit) { return null; }
            }
            return CK.shorten(line, 140);
        });
    } else if (kind === "field") {
        needle = CK.subst(a.field, lookup, false);
        expected = CK.has(a, "equals") ? CK.subst(a.equals, lookup, false) : CK.subst(a.contains, lookup, false);
        desc = "field " + needle + (CK.has(a, "equals") ? " equals \"" : " contains \"") + expected + "\"";
        var seen = [];
        res = CK.firstMatch(lines, function (line) {
            var cells = CK.cells(line);
            var idParts = (cells[0] || "").split("/");
            var lastId = idParts[idParts.length - 1];
            if (cells.length < 4 || cells[1] === "GuiLabel" || (cells[2] !== needle && lastId !== needle)) { return null; }
            seen.push(cells[3]);
            var okText = CK.has(a, "equals") ? CK.same(cells[3], expected, ic) : CK.includes(cells[3], expected, ic);
            return okText ? "text \"" + cells[3] + "\"" : null;
        });
        if (!res.found) { res.detail = seen.length === 0 ? "field not found" : "field text is \"" + seen.join("\", \"") + "\""; }
    } else {
        wantType = String(a.status);
        wantText = CK.has(a, "text") ? CK.subst(a.text, lookup, false) : null;
        desc = "status " + wantType + (wantText !== null ? " text \"" + wantText + "\"" : "");
        var lastStatus = "";
        res = CK.firstMatch(lines, function (line) {
            var cells = CK.cells(line);
            if (cells[0] !== "STATUSBAR") { return null; }
            var mt = /MessageType=([^;]*)/.exec(cells[3] || "");
            var type = mt ? CK.trim(mt[1]) : "";
            lastStatus = "type \"" + type + "\" text \"" + (cells[2] || "") + "\"";
            if (wantType !== "*" && !CK.same(type, wantType, ic)) { return null; }
            if (wantText !== null && !CK.includes(cells[2] || "", wantText, ic)) { return null; }
            return lastStatus;
        });
        if (!res.found) { res.detail = lastStatus === "" ? "no status bar in the dump" : "status bar is " + lastStatus; }
    }

    if (a.not === true) {
        desc = "NOT " + desc;
        return { ok: !res.found, desc: desc, detail: res.found ? "found: " + res.detail : "not found" };
    }
    return { ok: res.found, desc: desc, detail: res.found ? res.detail : (res.detail !== "" ? res.detail : "not found") };
};

// All assertions of one check against a dump. Returns { pass, results: [{ ok, desc, detail }] }; pass = every assertion ok.
CK.evaluate = function (dumpText, expectList, lookup) {
    var sections = CK.parseDump(dumpText);
    var results = [];
    var pass = true;
    var i, r;
    for (i = 0; i < expectList.length; i++) {
        try {
            r = CK.evalOne(sections, expectList[i], lookup);
        } catch (e) {
            r = { ok: false, desc: CK.assertionKind(expectList[i]), detail: "error: " + e.message };
        }
        if (!r.ok) { pass = false; }
        results.push(r);
    }
    return { pass: pass, results: results };
};

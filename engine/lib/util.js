// lib\util.js - small helpers shared by the engine. Evaluated by runner.js (defines globals). JScript ES3, ASCII only.

var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function two(n) { return ("0" + n).slice(-2); }
function ymd(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()); }
function stamp(d) { return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); }
function fileStamp(d) { return ymd(d) + "_" + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds()); }
function msg(e) { return (e.message || e.description || String(e)) + (e.number ? " [0x" + ((e.number >>> 0).toString(16)) + "]" : ""); }
function quiet(f) { try { return { ok: true, v: f() }; } catch (e) { return { ok: false, err: msg(e) }; } }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function tsvCell(s) { return String(s).replace(/[\t\r\n]+/g, " "); }

function ensureFolder(path) {
    if (fso.FolderExists(path)) { return; }
    var parent = fso.GetParentFolderName(path);
    if (parent !== "") { ensureFolder(parent); }
    fso.CreateFolder(path);
}

function readText(path) {
    var f = fso.OpenTextFile(path, 1), t;
    t = f.AtEndOfStream ? "" : f.ReadAll();
    f.Close();
    return t;
}

function writeUtf8(path, text) {
    var s = new ActiveXObject("ADODB.Stream");
    s.Type = 2;
    s.Charset = "utf-8";
    s.Open();
    s.WriteText(text);
    s.SaveToFile(path, 2);
    s.Close();
}

// SAP.Functions returns dates and times as COM date values (typeof "date"; a time has the year 1899): every value becomes text.
function norm(v) {
    if (v === null || typeof v === "undefined") { return ""; }
    if (typeof v === "object" && Object.prototype.toString.call(v) !== "[object Date]") { return "[object]"; }
    var s = String(v).replace(/\s+$/, ""), m, i;
    m = /^\w{3} (\w{3}) (\d{1,2}) (\d{1,2}):(\d{2}):(\d{2}) UTC[+-]\d{4} (\d{4})$/.exec(s);
    if (m) {
        if (parseInt(m[6], 10) < 1950) { return two(parseInt(m[3], 10)) + ":" + m[4] + ":" + m[5]; }
        for (i = 0; i < MONTHS.length; i++) { if (MONTHS[i] === m[1]) { return m[6] + "-" + two(i + 1) + "-" + two(parseInt(m[2], 10)); } }
    }
    return s;
}

// JScript has no JSON object: a small serializer for the run record.
function jsonString(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/[\x00-\x1f]/g, function (c) { return "\\u00" + ("0" + c.charCodeAt(0).toString(16)).slice(-2); }) + '"';
}

function toJson(v, ind) {
    var pad = ind || "", next = pad + "  ", parts = [], k, i;
    if (v === null || typeof v === "undefined") { return "null"; }
    if (typeof v === "number") { return isFinite(v) ? String(v) : "null"; }
    if (typeof v === "boolean") { return v ? "true" : "false"; }
    if (typeof v === "string") { return jsonString(v); }
    if (Object.prototype.toString.call(v) === "[object Array]") {
        if (v.length === 0) { return "[]"; }
        for (i = 0; i < v.length; i++) { parts.push(next + toJson(v[i], next)); }
        return "[\n" + parts.join(",\n") + "\n" + pad + "]";
    }
    for (k in v) { if (has(v, k)) { parts.push(next + jsonString(k) + ": " + toJson(v[k], next)); } }
    if (parts.length === 0) { return "{}"; }
    return "{\n" + parts.join(",\n") + "\n" + pad + "}";
}

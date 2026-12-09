// Stand-in for engine\lib\rfc.js in the offline tests (run_tests.ps1): no SAP, no logon dialog. The tests copy it over lib\rfc.js of a scratch project.
// logon "logs on" to the system named in <project>\fake_system.txt (SID/CLIENT/USER, default DEV/100/TESTER, language EN) and every logon and logoff
// is a line in <project>\stub_rfc.log, so a test can count how often the engine logged on. The fixture tasks call no function module.
var RFC = {
    conn: null,
    funcs: null,
    trace: [],
    latest: {},
    onCall: null,
    task: "",
    info: { sid: "?", host: "?", release: "?", db: "?", os: "?", client: "?", user: "?", language: "" }
};

function fail(text) {
    var e = new Error(text);
    e.custom = true;
    return e;
}

function readFile(path) {
    var f = fso.OpenTextFile(path, 1), t = f.ReadAll();
    f.Close();
    return t;
}

function stubLog(text) {
    var f = fso.OpenTextFile(ROOT + "\\stub_rfc.log", 8, true);
    f.WriteLine(text);
    f.Close();
}

RFC.logon = function () {
    var live = fso.FileExists(ROOT + "\\fake_system.txt") ? readFile(ROOT + "\\fake_system.txt").replace(/\s+$/, "") : "DEV/100/TESTER", p = live.split("/");
    stubLog("logon " + live);
    stubLog("env SNC_LIB_64=" + shell.Environment("Process")("SNC_LIB_64"));   // what the worker was given (the adapter test looks at it)
    RFC.info.sid = p[0];
    RFC.info.client = p[1];
    RFC.info.user = p[2];
    RFC.info.host = "stubhost";
    RFC.info.release = "stub";
    RFC.info.language = "EN";
    return "";
};

RFC.logoff = function () { stubLog("logoff"); };

RFC.call = function (label, fm) { throw fail("the stand-in library cannot call function module " + fm); };

function callCounts(rec) { return ""; }

// rz10\run.js - transaction RZ10. Parameters: config.js in this folder.
var fso = new ActiveXObject("Scripting.FileSystemObject");
var ARG = WScript.Arguments.Named;   // /config:<file> /lib:<dir> /capture:<dir>, given by the runner
var CONFIG;
var cfgPath = ARG.Exists("config") ? ARG.Item("config") : fso.GetParentFolderName(WScript.ScriptFullName) + "\\config.js";
var cfgFile = fso.OpenTextFile(cfgPath, 1);
eval(cfgFile.ReadAll());
cfgFile.Close();

var application = GetObject("SAPGUI").GetScriptingEngine;
var connection = application.Children(CONFIG.CONNECTION_INDEX);
var session = connection.Children(CONFIG.SESSION_INDEX);

// ==== SCREEN-CAPTURE BEGIN (optional: delete this block and every line ending with // [CAPTURE]) ====
// captureScreen(label) saves a screenshot + screen dump; the work is done by lib\screen_capture.js.
// A failing capture never stops the script and never opens a pop-up (the message is printed only under cscript).
var SC = null;
var CAPTURE_STEP = 0;
function captureScreen(label) {
    try {
        if (SC === null) {
            if (!ARG.Exists("lib")) { throw new Error("no /lib:<engine lib folder> given"); }
            var libFile = fso.OpenTextFile(ARG.Item("lib") + "\\screen_capture.js", 1);
            eval(libFile.ReadAll());
            libFile.Close();
        }
        CAPTURE_STEP++;
        SC.captureStep(session, WScript.ScriptFullName, CAPTURE_STEP, label, ARG.Exists("capture") ? ARG.Item("capture") : "");
    } catch (e) {
        if (/cscript\.exe$/i.test(WScript.FullName)) { WScript.Echo("captureScreen failed: " + e.message); }
    }
}
// ==== SCREEN-CAPTURE END ====

// ==== EXPORT BEGIN (optional: delete this block when the step passes no values to a later step) ====
// exportValues("NAME", [values]) writes export_NAME.txt (one value per line, ASCII) into this step's output folder. A later step takes it
// with { step: "<later>", input: { KEY: "<this step>.NAME" } } in scenario.js. Write only what the later step needs, already filtered.
function exportValues(name, values) {
    if (!ARG.Exists("capture")) { throw new Error("no /capture:<folder> given"); }
    var out = fso.CreateTextFile(ARG.Item("capture") + "\\export_" + name + ".txt", true, false);
    for (var n = 0; n < values.length; n++) { out.WriteLine(values[n]); }
    out.Close();
}
// ==== EXPORT END ====



session.findById("wnd[0]").maximize();
// An empty TRANSACTION marks a continuation step: it starts on the screen the previous step left and does not open a transaction.
if (CONFIG.TRANSACTION !== "") {
    session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
    session.findById("wnd[0]").sendVKey(0);
}
// Value of a parameter in the classic parameter list on the screen (name in column 1, value in column 45 of the same row), read page by
// page; null = the parameter is not in the list. The scroll position is always set through a fresh path.
function parameterValue(name) {
    var scroll = session.findById("wnd[0]/usr").VerticalScrollbar;
    var maximum = Number(scroll.Maximum);
    var pageSize = Number(scroll.PageSize);
    for (var position = 0; position <= maximum + pageSize; position += pageSize) {
        session.findById("wnd[0]/usr").VerticalScrollbar.Position = (position > maximum ? maximum : position);
        var area = session.findById("wnd[0]/usr");
        for (var i = 0; i < area.Children.Count; i++) {
            var child = area.Children(i);
            var m = /lbl\[1,(\d+)\]$/.exec(child.Id);
            if (m && child.Text.replace(/\s+$/, "") === name) {
                try { return session.findById("wnd[0]/usr/lbl[45," + m[1] + "]").Text.replace(/\s+$/, ""); } catch (e) { return ""; }
            }
        }
        if (position >= maximum) { break; }
    }
    return null;
}

function openRz10() {
    session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
    session.findById("wnd[0]").sendVKey(0);
}

// Choose the profile in the F4 hit list (this also fills the profile version) and select extended maintenance.
function chooseProfile(profile) {
    session.findById("wnd[0]").sendVKey(4);
    var found = false;
    for (var row = 3; row < 3 + 100 && !found; row++) {
        var label = session.findById("wnd[1]/usr/lbl[1," + row + "]");
        if (label.text.replace(/\s+$/, "") === profile) { label.setFocus(); found = true; }
    }
    if (!found) { throw new Error("profile " + profile + " is not in the F4 hit list"); }
    session.findById("wnd[1]").sendVKey(2);
    session.findById("wnd[0]/usr/radSPFL1010-EXPERT").select();
}

// True while the RZ10 start screen is still shown (the extended maintenance radio button exists there only).
function onStartScreen() {
    try { session.findById("wnd[0]/usr/radSPFL1010-EXPERT"); return true; } catch (e) { return false; }
}

// Choose the profile and press Display or Change (button id). Returns false when RZ10 stays on the start screen (for example the warning
// "Internal error: cannot check whether profile is current" of an instance profile whose host is not reachable): nothing was changed then.
function openProfile(profile, buttonId) {
    chooseProfile(profile);
    captureScreen("before press " + buttonId + " " + profile); // [CAPTURE]
    session.findById("wnd[0]/usr/" + buttonId).press();
    return !onStartScreen();
}

// How far the profile in work got: "read" (only read, nothing changed), "change" (open for change, the edit is not saved), "saved" (the
// Save button was pressed: the profile may be saved, activated or not, and the value is not verified until the script says so).
var phase = "";

// One profile. Returns null when RZ10 cannot open it (nothing was changed), else { status, value, confirmation }; throws on any other problem.
// Read it first: it is changed only when it does not have the parameter yet (so a repeated run skips what is done); a profile that has the
// parameter with another value is not touched (error). After the change it is read again and must show the wanted value.
function processProfile(profile) {
    var confirmation = "";
    phase = "read";
    openRz10();
    if (!openProfile(profile, "btnSHOW_PUSH")) { return null; }
    var current = parameterValue(CONFIG.PARAM_NAME);
    if (current !== null && current !== CONFIG.PARAM_VALUE) {
        throw new Error("profile already has " + CONFIG.PARAM_NAME + " = \"" + current + "\" (wanted \"" + CONFIG.PARAM_VALUE + "\"): not changed");
    }
    if (current === null) {
        openRz10();
        if (!openProfile(profile, "btnEDIT_PUSH")) { return null; }
        phase = "change";
        captureScreen("before press btn[5] create"); // [CAPTURE]
        session.findById("wnd[0]/tbar[1]/btn[5]").press();
        session.findById("wnd[0]/usr/ctxtPARAMETER_INTERNAL-PARNAME").text = CONFIG.PARAM_NAME;
        session.findById("wnd[0]/usr/sub:SAPLSPF2:0030[0]/txtPARAMETER_INT_VALUES-PVALUE[0,0]").text = CONFIG.PARAM_VALUE;
        captureScreen("before press btn[16] copy"); // [CAPTURE]
        session.findById("wnd[0]/tbar[1]/btn[16]").press();
        // popup "The parameter name is not known. Do you still want to [use] it?" - Yes
        captureScreen("before press btnKNOPF1 yes"); // [CAPTURE]
        session.findById("wnd[1]/usr/btnKNOPF1").press();
        captureScreen("before press btn[3] back to the list"); // [CAPTURE]
        session.findById("wnd[0]/tbar[0]/btn[3]").press();
        // Copy on the parameter list takes over the change; without it Back asks "The profile was changed. Save changes?"
        captureScreen("before press btn[16] copy in the list"); // [CAPTURE]
        session.findById("wnd[0]/tbar[1]/btn[16]").press();
        captureScreen("before press btn[3] back to the start screen"); // [CAPTURE]
        session.findById("wnd[0]/tbar[0]/btn[3]").press();
        phase = "saved";
        captureScreen("before press btn[11] save"); // [CAPTURE]
        session.findById("wnd[0]/tbar[0]/btn[11]").press();
        // popup "Errors detected in parameter values. Display values?" - No (the parameter is unknown to the kernel)
        captureScreen("before press btnSPOP-OPTION2 no"); // [CAPTURE]
        session.findById("wnd[1]/usr/btnSPOP-OPTION2").press();
        // popup "Do you want to activate the profile?" - Yes
        captureScreen("before press btnSPOP-OPTION1 yes"); // [CAPTURE]
        session.findById("wnd[1]/usr/btnSPOP-OPTION1").press();
        // information popup "Profile <name> (version <n>) saved and activated": its text is the confirmation and must name the profile
        confirmation = session.findById("wnd[1]/usr/txtMESSTXT1").Text.replace(/\s+$/, "") + " " + session.findById("wnd[1]/usr/txtMESSTXT2").Text.replace(/\s+$/, "");
        if (confirmation.indexOf(profile) < 0) { throw new Error("unexpected confirmation \"" + confirmation + "\""); }
        captureScreen("before press popup information"); // [CAPTURE]
        session.findById("wnd[1]/tbar[0]/btn[0]").press();
        // note popup about restarting the application servers
        captureScreen("before press popup note"); // [CAPTURE]
        session.findById("wnd[1]/tbar[0]/btn[0]").press();
        openRz10();
        if (!openProfile(profile, "btnSHOW_PUSH")) { throw new Error("the profile was changed but cannot be displayed to verify it: " + session.findById("wnd[0]/sbar").Text); }
        current = parameterValue(CONFIG.PARAM_NAME);
        if (current !== CONFIG.PARAM_VALUE) {
            throw new Error("after the change " + CONFIG.PARAM_NAME + " is " + (current === null ? "missing" : "\"" + current + "\"") + " (wanted \"" + CONFIG.PARAM_VALUE + "\")");
        }
    }
    // the screen now shows the profile in display mode with the parameter: the visible final state
    captureScreen("final state " + profile); // [CAPTURE]
    return { status: (confirmation !== "" ? "CHANGED" : "ALREADY_SET"), value: current, confirmation: confirmation };
}

function popupOpen() {
    try { session.findById("wnd[1]"); return true; } catch (e) { return false; }
}

// Answer open popups with No, else Cancel, else Enter (a question about unsaved changes is answered No: the edit is discarded).
function closePopups() {
    var ids = ["wnd[1]/usr/btnKNOPF2", "wnd[1]/usr/btnSPOP-OPTION2", "wnd[1]/usr/btnKNOPF3", "wnd[1]/usr/btnSPOP-OPTION_CAN", "wnd[1]/tbar[0]/btn[0]"];
    for (var guard = 0; guard < 6 && popupOpen(); guard++) {
        var pressed = false;
        for (var k = 0; k < ids.length && !pressed; k++) {
            try { session.findById(ids[k]).press(); pressed = true; } catch (e) { }
        }
        if (!pressed) { try { session.findById("wnd[1]").close(); } catch (e2) { return; } }
    }
}

// After a failure: back to a known state, the RZ10 start screen without a popup. False = not reachable (the script must stop, going on blindly
// could press buttons on the wrong screen).
function recover() {
    for (var attempt = 0; attempt < 5; attempt++) {
        try {
            closePopups();
            openRz10();
            if (!popupOpen() && onStartScreen()) { return true; }
        } catch (e) { }
    }
    return false;
}

// The exports of this step (shown in the log, read by the report builder):
//   RESULT      one line per processed profile: name, CHANGED or ALREADY_SET, parameter value read back, confirmation text of SAP
//   NOT_OPENED  profiles RZ10 cannot open (typically leftovers of a system copy): ignored on purpose
//   FAILED      one line per profile that failed unexpectedly: name, phase (read / change / saved), error text
var notOpened = [];
var failed = [];
var results = [];
var lastOk = "";
function writeExports() {
    exportValues("RESULT", results);
    if (notOpened.length > 0) { exportValues("NOT_OPENED", notOpened); }
    if (failed.length > 0) { exportValues("FAILED", failed); }
}

// Once per profile of the input list. A profile that fails is recorded, SAP is brought back to the start screen and the loop goes on with the
// next profile; the step is reported as failed at the end. Only when the start screen cannot be reached again the script stops at once.
for (var item = 0; item < CONFIG.PROFILES.length; item++) {
    var profile = CONFIG.PROFILES[item];
    var outcome = null;
    try {
        outcome = processProfile(profile);
    } catch (e) {
        failed.push(profile + "\t" + phase + "\t" + String(e.message || e.description || e).replace(/[\t\r\n]+/g, " "));
        captureScreen("failure " + profile); // [CAPTURE]
        if (!recover()) {
            writeExports();
            throw new Error("stopped: RZ10 could not be brought back to its start screen after the failure of " + profile + " (" + phase + "): " + failed[failed.length - 1]);
        }
        continue;
    }
    if (outcome === null) { notOpened.push(profile); continue; }
    results.push(profile + "\t" + outcome.status + "\t" + outcome.value + "\t" + outcome.confirmation);
    lastOk = profile;
}
writeExports();
if (lastOk === "") {
    throw new Error("no profile could be processed (not opened: " + notOpened.length + ", failed: " + failed.length + (failed.length > 0 ? "; first: " + failed[0] : "") + ")");
}
// end on the display of the last verified profile, so the post-check judges a real result
if (CONFIG.PROFILES[CONFIG.PROFILES.length - 1] !== lastOk) {
    openRz10();
    openProfile(lastOk, "btnSHOW_PUSH");
}
if (failed.length > 0) {
    var names = [];
    for (var f = 0; f < failed.length; f++) { names.push(failed[f].split("\t")[0] + " (" + failed[f].split("\t")[1] + ")"); }
    throw new Error(failed.length + " profile(s) failed, the others were processed: " + names.join(", "));
}

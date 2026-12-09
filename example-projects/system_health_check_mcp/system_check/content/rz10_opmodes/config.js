// Parameters of rz10_opmodes\run.js (transaction rz10, Utilities > Check all profiles > In operation modes; read-only).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
// The texts below are the lines the log may contain when everything is fine. language default: English text recorded on the sandbox, same on every system
// (the skill assumes an English logon). rz10_opmodes\check.js reports every other line of the log as a finding.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nrz10",
    // {LOG_TITLE_TEXT} of check.js: first line of the log, also proves the right screen. language default @fixed
    LOG_TITLE_TEXT: "Testing server profiles used in operation modes",
    // {LOG_SECTION_TEXT}: heading of the second part of the log. language default @fixed
    LOG_SECTION_TEXT: "Testing of instance profiles with work process distributions",
    // {OK_TEXT}: the result line of a check without findings (the wording of the check of the active servers; not yet seen in this log, see ASSUMES in check.js). language default @fixed
    OK_TEXT: "No errors found"
};

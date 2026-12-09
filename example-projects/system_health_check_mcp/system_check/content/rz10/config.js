// Parameters of rz10\run.js (transaction rz10, Utilities > Check all profiles > Of active servers; read-only).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
// The texts below are the lines the profile check log may contain when everything is fine. language default: English text recorded on the sandbox, same on every system
// (the skill assumes an English logon). rz10\check.js reports every other line of the log as a finding.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nrz10",
    // {OK_TEXT} of check.js: the result line of a profile check without findings. language default @fixed
    OK_TEXT: "No errors found",
    // {LOG_TITLE_TEXT}: title line of the log. language default @fixed
    LOG_TITLE_TEXT: "Checking of profiles of the active server",
    // {LOG_INTRO_TEXT}: second line of the log. language default @fixed
    LOG_INTRO_TEXT: "Complete check of instance profiles",
    // {LOG_BLOCK_TEXT}: start of each block header ("Log for default profile ...", "Log for instance profile ...", "Log for entire check"). language default @fixed
    LOG_BLOCK_TEXT: "Log for ",
    // {PROFILE_NAME_TEXT}: label of the profile name line. language default @fixed
    PROFILE_NAME_TEXT: "Profile name",
    // {PROFILE_FILE_TEXT}: label of the physical profile file line. language default @fixed
    PROFILE_FILE_TEXT: "Physical profile name",
    // {SERVER_TEXT}: label of the checked server line. language default @fixed
    SERVER_TEXT: "Check on server"
};

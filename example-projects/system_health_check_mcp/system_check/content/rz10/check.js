// rz10\check.js - assertions of the step. POST judges the screen this step ended on (Display Profile Check Log: all profiles of the active server).
// Placeholders used (kind): all language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon), declared in rz10\config.js, @fixed
//   {OK_TEXT} {LOG_TITLE_TEXT} {LOG_INTRO_TEXT} {LOG_BLOCK_TEXT} {PROFILE_NAME_TEXT} {PROFILE_FILE_TEXT} {SERVER_TEXT}
// ASSUMES: the log of a consistent system consists only of the lines above (title, intro, block headers, profile name / file / server, "No errors found"), plus the continuation of a
//          long physical profile path: when the path does not fit on the line "Physical profile name : ..." (a profile directory on a Windows share, \\host\share\...) SAP
//          shows the path on its own line. A line that consists only of such a path (starts with \\, a drive letter and :\ or /, no spaces, nothing after it) is allowed.
//          Allow-list: any other line (an error or warning text of the check) is a finding.
// LIMIT:   a harmless extra line SAP adds in another release also FAILS (restrictive, a person looks). Checks only the server the session is logged on to
//          ("Of active servers" as recorded); English texts only. A path with a space in it is not recognized and FAILS.
var CHECK = {
    POST: {
        label: "rz10: profiles of the active server are consistent",
        expect: [
            { contains: "{LOG_TITLE_TEXT}", ignoreCase: true, label: "right screen: profile check log" },
            { contains: "{OK_TEXT}", ignoreCase: true, section: "CONTENT", label: "at least one profile check result: no errors found" },
            { regex: "/usr/lbl\\[\\d+,\\d+\\]\\tGuiLabel\\t[^\\t]*\\t(?!\\s*(?:{LOG_TITLE_TEXT}|{LOG_INTRO_TEXT}|{LOG_BLOCK_TEXT}|{PROFILE_NAME_TEXT}|{PROFILE_FILE_TEXT}|{SERVER_TEXT}|{OK_TEXT})|\\s*\\t|\\s*(?:\\\\\\\\|[A-Za-z]:\\\\|/)[^\\s\\t]*\\s*\\tfalse)", flags: "i", not: true, section: "CONTENT", label: "no log line other than the known ones" }
        ]
    }
};

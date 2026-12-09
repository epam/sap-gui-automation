// rz10_opmodes\check.js - assertions of the step. POST judges the screen this step ended on (Display Profile Check Log: profiles used in operation modes).
// Placeholders used (kind): all language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon), declared in rz10_opmodes\config.js, @fixed
//   {LOG_TITLE_TEXT} {LOG_SECTION_TEXT} {OK_TEXT}
// ASSUMES: a consistent system produces a log made only of the two headings and result lines "{OK_TEXT}" (the wording of the check of the active servers). Allow-list: any other line
//          (a server without start profile, an inactive server, a work process count above the limit, an unknown parameter ...) is a finding.
// LIMIT:   the log of a clean system was not seen when this check was written. If SAP words a clean result differently, the check FAILS (restrictive)
//          and a person reads the screen; then add that wording to config.js. English texts only.
var CHECK = {
    POST: {
        label: "rz10_opmodes: profiles used in operation modes are consistent",
        expect: [
            { contains: "{LOG_TITLE_TEXT}", ignoreCase: true, label: "right screen: profile check log of the operation modes" },
            { regex: "/usr/lbl\\[\\d+,\\d+\\]\\tGuiLabel\\t[^\\t]*\\t(?!\\s*(?:{LOG_TITLE_TEXT}|{LOG_SECTION_TEXT}|{OK_TEXT})|\\s*\\t)", flags: "i", not: true, section: "CONTENT", label: "no log line other than the known ones" }
        ]
    }
};

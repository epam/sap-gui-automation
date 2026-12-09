// smq1\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {EMPTY_LIST_TEXT}  language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in smq1\config.js)
var CHECK = {
    POST: {
        label: "smq1: no outbound qRFC queue entries",
        expect: [
            { contains: "{EMPTY_LIST_TEXT}", ignoreCase: true, label: "list is empty" }
        ]
    }
};

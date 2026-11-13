// smq1\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {EMPTY_LIST_TEXT}  language default: recorded dev logon-language text, override in system_parameters only if another logon language is used (declared in smq1\config.js)
var CHECK = {
    POST: {
        label: "smq1: no outbound qRFC queue entries",
        expect: [
            { contains: "{EMPTY_LIST_TEXT}", ignoreCase: true, label: "list is empty" }
        ]
    }
};
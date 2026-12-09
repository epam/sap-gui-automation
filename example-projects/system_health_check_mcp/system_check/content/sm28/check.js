// sm28\check.js - assertions of the step. POST judges the screen this step ended on (the result of the initial consistency check, shown on opening SM28).
// Placeholders used (kind):
//   {OK_TEXT}  language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in sm28\config.js, @fixed)
// ASSUMES: when the check finds problems SM28 does not show the OK text (restrictive: any other result FAILS and a person reads the screenshot).
// LIMIT:   the text is English; on a system logged on in another language the check FAILS (text not found).
var CHECK = {
    POST: {
        label: "sm28: initial consistency check reports no errors",
        expect: [
            { contains: "{OK_TEXT}", ignoreCase: true, section: "CONTENT", label: "check result: no errors reported" }
        ]
    }
};

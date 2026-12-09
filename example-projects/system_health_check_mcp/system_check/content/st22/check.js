// st22\check.js - assertions of the step. POST judges the screen this step ended on (ST22 after Start, all users, all clients).
// Placeholders used (kind):
//   {NO_DUMPS_TEXT}  language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon) (declared in st22\config.js, @fixed)
// ASSUMES: when no short dump matches, ST22 stays on the selection screen with the warning "{NO_DUMPS_TEXT}"; when there are dumps it shows the list of runtime errors (a grid).
//          Any dump in the window (today and yesterday, set in scenario.js) is a finding, whatever its kind.
// LIMIT:   the count of dumps is written to the log and the report. A system on which a dump is routine fails every run until it is looked at; no dump kind is ignored.
//          The dates are typed in the user date format; if the format of the logon user differs from DATE_FORMAT the selection is wrong (see README).
var CHECK = {
    POST: {
        label: "st22: no short dumps in the window",
        expect: [
            { status: "W", text: "{NO_DUMPS_TEXT}", label: "ST22 reports that no short dump matches" },
            { gridRows: {}, equals: 0, ifNoGrid: "zero", label: "short dumps in the list" }
        ]
    }
};

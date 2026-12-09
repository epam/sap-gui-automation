// sm21\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind): none.
var CHECK = {
    POST: {
        label: "sm21: no high severity system log messages",
        expect: [
            { gridRows: {}, equals: 0, ifNoGrid: "zero", label: "high severity messages in the date range" }
        ]
    }
};
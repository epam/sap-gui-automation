// secstore\check.js - assertions of the step. POST judges the screen this step ended on (the log of the entry check). The action on pass/fail is set in scenario.js.
// Placeholders used (kind): none. The assertions use technical names (grid columns T_MSG / IDENT) and the language-independent icon code @5C = error (red); @5D = warning, @5B = information.
// Warnings ("You can delete this entry") are not judged here: a person reads them in the screenshot.
var CHECK = {
    POST: {
        label: "secstore: entry check has no error (red) entries",
        expect: [
            { contains: "T_MSG", section: "SHELLS", label: "right screen: log of the entry check (column T_MSG)" },
            { gridRows: {}, min: 1, label: "entries were checked" },
            { regex: "^\\d+\\t@5C\\\\Q", not: true, section: "SHELLS", label: "no entry with error (red)" }
        ]
    }
};

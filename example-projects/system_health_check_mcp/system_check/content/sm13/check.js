// sm13\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind): none (the filters of the step are all @fixed in sm13\config.js and the assertions use technical names).
var CHECK = {
    POST: {
        label: "sm13: no update requests",
        expect: [
            { contains: "VBMANDT", section: "SHELLS", label: "right screen: update request list (column VBMANDT)" },
            { gridRows: {}, equals: 0, label: "update requests in the list" }
        ]
    }
};

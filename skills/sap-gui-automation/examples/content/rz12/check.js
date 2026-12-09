// rz12\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {SERVER}, {SYSTEM_ID}  built-in from the live session (no parameter, no declaration)
//   {INSTANCES}            list the sm51 step exports at run time, read from the system (declared as INSTANCES: [] in rz12\config.js).
//                          Inside this regex the engine (2.9 and later) expands the list to "any of its values", each escaped.
// ASSUMES: every row of the list (the Instance column is the labels lbl[22,<row>], data rows from row 3 on) names an instance that SM51 lists: <host>_<SID>_<number>.
// LIMIT:   SM51 lists only the ACTIVE instances: an entry of a stopped instance of this system is reported too (restrictive on purpose).
//          An empty list matches nothing, so every entry would be reported (the engine stops the scenario earlier when an export is empty).
var CHECK = {
    POST: {
        label: "rz12: all RFC server group entries belong to an instance of this system",
        expect: [
            { contains: "{SERVER}_{SYSTEM_ID}_", ignoreCase: true, section: "CONTENT", label: "right screen: this instance is listed" },
            { regex: "lbl\\[22,(?:[3-9]|[1-9]\\d+)\\]\\tGuiLabel\\t\\t(?!{INSTANCES})", flags: "i", not: true, section: "CONTENT", label: "no entry of an instance that SM51 does not list" }
        ]
    }
};

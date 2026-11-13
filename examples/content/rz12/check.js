// rz12\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {SYSTEM_ID}    built-in from the live session (no parameter, no declaration)
//   {SOURCE_HOST}  system-specific: no default, set in system_parameters\<SID>\global.js (ask the team that did the copy; it is not in SAP of the new system)
var CHECK = {
    POST: {
        label: "rz12: RFC server groups only on this system",
        expect: [
            { contains: "{SYSTEM_ID}", label: "right screen: instances of this system listed" },
            { contains: "{SOURCE_HOST}", ignoreCase: true, not: true, label: "no RFC group entry of the source host" }
        ]
    }
};
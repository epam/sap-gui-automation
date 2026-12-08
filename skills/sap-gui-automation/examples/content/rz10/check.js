// rz10\check.js - assertions of step rz10. Used only when scenario.js names it for the step.
//   PRE   the screen the PREVIOUS step (rz10_list) left: the RZ10 start screen with no popup and no error message. Stops the run before anything is changed.
//   POST  the screen the step ended on: the last profile of the list, read again in extended display, shows the parameter with the wanted value.
//         (run.js already stops with an error for any profile whose read-back differs; this judges the final screen as evidence.)
// {PLACEHOLDERS} used, both declared in rz10\config.js:
//   {PARAM_NAME}    default in this config.js, same on every system   (@fixed)
//   {PARAM_VALUE}   default in this config.js, same on every system   (@fixed)
var CHECK = {
    POST: {
        label: "last profile shows the parameter with the wanted value",
        expect: [
            { regex: "\\s{PARAM_NAME}\\s+{PARAM_VALUE}\\s*$", section: "SHELLS", label: "parameter row in the profile list" }
        ]
    },
    PRE: {
        label: "RZ10 start screen, no popup, no error message",
        expect: [
            { regex: "ctxtSPFL1010-PFNAME", label: "profile name field is on the screen" },
            { regex: "wnd\\[1\\]", section: "SCREEN CONTEXT", not: true, label: "no popup is open" },
            { status: "E", not: true, label: "no error message in the status bar" }
        ]
    }
};

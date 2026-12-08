// rz10_list\check.js - assertions of step rz10_list. Used only when scenario.js names it for the step.
//   POST  the screen the step ended on: the RZ10 start screen with no popup and no error message, so the next step starts where it expects to.
// No {PLACEHOLDERS} are used: the field name is a technical id (the same on every system and in every logon language).
var CHECK = {
    POST: {
        label: "RZ10 start screen, no popup, no error message",
        expect: [
            { regex: "ctxtSPFL1010-PFNAME", label: "profile name field is on the screen" },
            { regex: "wnd\\[1\\]", section: "SCREEN CONTEXT", not: true, label: "no popup is open" },
            { status: "E", not: true, label: "no error message in the status bar" }
        ]
    }
};

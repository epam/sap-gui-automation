// {{NAME}}\check.js - assertions of step {{NAME}}. Optional; used only when scenario.js names it for the step (pre: / post:).
// What is judged:
//   PRE   the screen the PREVIOUS step left, dumped just before this step runs (to judge a specific screen, put a read-only open step before this one).
//   POST  the screen this step itself ended on.
// What happens on pass/fail (skip / stop / continue) is NOT here: it is set per step in scenario.js.
// One PRE and one POST per step, each with as many assertions as needed; a check that two steps need is copied into both step folders.
// Expected values are {PLACEHOLDERS}, never a literal that belongs to one system. LIST EVERY {PLACEHOLDER} the assertions use below, one line
// each, with its kind (the exact words), so a later reader knows at once whether it needs configuring:
//   {SYSTEM_ID}      built-in from the live session                      (also {CLIENT} {USER} {LANGUAGE} {SERVER}; no parameter, no declaration)
//   {PARAM_VALUE}    default in this config.js, same on every system      (declared in {{NAME}}\config.js, @fixed)
//   {EMPTY_TEXT}     language default: recorded dev logon-language text, override in system_parameters only if another logon language is used
//                                                                        (declared in {{NAME}}\config.js with the recorded text)
//   {OTHER_HOST}     system-specific: no default, set in system_parameters\<SID>\global.js (say how to find it)
// ASSUMES / LIMIT: what the check takes for granted that the session cannot confirm (it knows only its own instance, client, user and logon language;
// the list is complete; ...) and what the check does where that stops being true. One line each, agreed with the user when the check was built.
// A check is restrictive: when unsure it FAILS (or the step is evidence only); it never passes for lack of a reason to fail.
//   ASSUMES: {{what the check takes for granted}}
//   LIMIT:   {{where it stops being true, and what the check then reports}}
// A {PLACEHOLDER} with no value anywhere is an ERROR before the run in a project that has no system_parameters folders, and a WARNING (the
// check will FAIL) in a project that has them but none for the logged-on system.
// Assertion forms and patterns: reference\scenarios-and-checks.md. Test them offline against a saved dump (both directions) before any run.
var CHECK = {
    PRE: {
        label: "{{what is judged before the step}}",
        expect: [
            { row: ["{PARAM_NAME}", "{PARAM_VALUE}"] }
        ]
    },
    POST: {
        label: "{{what is judged after the step}}",
        expect: [
            { row: ["{PARAM_NAME}", "{PARAM_VALUE}"] }
        ]
    }
};

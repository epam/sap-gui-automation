// Parameters of {{NAME}}\run.js (transaction {{TCODE}}).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
// Every parameter - and every {PLACEHOLDER} the step's check.js uses - has a comment above it that names which of these kinds it is, in these
// words, so a later reader knows at once whether it must be adjusted for another system (most values need nothing):
//   default in this config.js, same on every system        ends with @fixed. Nothing to adjust.
//   language default: recorded dev logon-language text, override in system_parameters only if another logon language is used
//                                                          a text a check looks for (an empty-list text, a status tooltip, a marker word):
//                                                          DECLARE it here with the recorded text so the check works with no system parameters,
//                                                          and end the comment with @fixed so /strict does not ask for it (a system parameter still overrides it).
//   system-specific: no default, set in system_parameters\<SID>\global.js (say how to find it)
//                                                          only for a value nobody can default (a host, a client, a path, a variant).
//   (built-in from the live session: {SYSTEM_ID} {CLIENT} {USER} {LANGUAGE} {SERVER} are not declared anywhere.)
// A recorded value that a scenario overrides (an absolute date the scenario replaces with @today-N) also says "scenario.js overrides it".
// A parameter that holds a list (values another step exported, scenario.js: input: { KEY: "<step>.<NAME>" }) is declared as an empty array, KEY: [],
// and run.js loops over CONFIG.KEY and/or check.js uses {KEY}; KEY=a,b on the command line gives it values for one run.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen; added if the recording had none).
    // Empty string = continuation step: no transaction is opened, the step starts on the screen the previous step left (used when a check is needed in the
    // middle of a transaction that cannot be reopened without losing its state: split the script there into two steps).
    TRANSACTION: "{{TRANSACTION}}"{{PARAMETERS}}
};

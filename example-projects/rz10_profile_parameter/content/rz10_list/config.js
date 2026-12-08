// Parameters of rz10_list\run.js (transaction RZ10): read-only. Opens the F4 profile list of the start screen and exports the profile names that
// pass the two filters below as the list PROFILES (the step rz10 takes it in scenario.js: input: { PROFILES: "rz10_list.PROFILES" }).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field.
    TRANSACTION: "/nrz10",
    // Profile types (column "Type" of the F4 hit list) that are exported: the default profile and the instance profiles; the start profile is left out.
    // language default: recorded dev logon-language text, override in system_parameters only if another logon language is used @fixed
    PROFILE_TYPES: ["Default Profile", "Instance Profile"],
    // Regular expression: profile names that match it are NOT exported. "_ASCS" = the ABAP central services instance profiles
    // (<SID>_ASCS<nn>_<host>); empty = nothing is left out. Not a system value: the SAP naming of instance profiles is the same on every system. @fixed
    PROFILE_SKIP: "_ASCS"
};

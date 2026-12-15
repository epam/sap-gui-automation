// content\rz10_profiles\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "rz10_profiles",
    TITLE: "RZ10 - profiles stored in the database",
    DESCRIPTION: "Lists the DEFAULT profile and every instance profile as stored in the database (RZ10), with the parameters written in each, as a basis for any analysis of profile parameters; information only, it judges no value.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "PFL_GET_PROFILE_LIST", ACCESS: "read", PURPOSE: "the profiles stored in the database (header: name, version, server, file, last change)" },
        { NAME: "PFL_READ_PROFILE_FROM_DB", ACCESS: "read", PURPOSE: "the content of one profile (its newest version in the database)" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "profiles", TITLE: "Profiles", PRIMARY: true, COLUMNS: [
            { NAME: "PROFILE", TITLE: "Profile", TYPE: "text", MEANING: "Name of the profile in the database (TPFHT-PFNAME)." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "D default profile, I instance profile." },
            { NAME: "VERSION", TITLE: "Version", TYPE: "text", MEANING: "Newest version in the database; this is the version read." },
            { NAME: "SERVER", TITLE: "Server", TYPE: "text", MEANING: "Application server the profile belongs to, as stored in the header (SERVERNAME)." },
            { NAME: "FILE", TITLE: "File", TYPE: "text", MEANING: "The profile file the database copy belongs to (PFFILE)." },
            { NAME: "TEXT", TITLE: "Text", TYPE: "text", MEANING: "Short text of the profile version." },
            { NAME: "CHANGED_ON", TITLE: "Changed on", TYPE: "date", MEANING: "Date of the last change of the database copy (MDATE)." },
            { NAME: "CHANGED_BY", TITLE: "Changed by", TYPE: "text", MEANING: "User of the last change (MUSR)." },
            { NAME: "PARAMETERS", TITLE: "Parameters", TYPE: "number", MEANING: "Number of parameters written in this profile." }
        ] },
        { ID: "parameters", TITLE: "Parameters written in the profiles", COLUMNS: [
            { NAME: "PROFILE", TITLE: "Profile", TYPE: "text", MEANING: "Name of the profile." },
            { NAME: "TYPE", TITLE: "Type", TYPE: "text", MEANING: "D default profile, I instance profile." },
            { NAME: "SERVER", TITLE: "Server", TYPE: "text", MEANING: "Application server of the profile, from its header." },
            { NAME: "NAME", TITLE: "Parameter", TYPE: "text", MEANING: "Name of the parameter (PARNAME)." },
            { NAME: "VALUE", TITLE: "Value as written", TYPE: "text", MEANING: "The value as written in the profile (PVALUE); variables such as $(SAPSYSTEMNAME) are NOT replaced." },
            { NAME: "STATE", TITLE: "State", TYPE: "text", MEANING: "PSTATE as the function module returns it; mostly empty, on one sandbox 'M' for a few parameters; the meaning is not documented here." }
        ] }
    ],

    ASSUMPTIONS: [
        "This is the database copy of the profiles that RZ10 maintains, newest version each. It can differ from the profile files on the servers (not imported, or changed on the file system) and from the values a running instance uses (not restarted, changed dynamically in RZ11); neither is checked here.",
        "All profiles of type D and I stored in the database are listed, also those of servers that no longer exist; whether a server is active is not checked. Start profiles are not read.",
        "A row of the profile content with a parameter name is a parameter; rows without one are comments (the change history RZ10 writes) and are skipped (inferred from a sample, not documented).",
        "Only what is written in a profile is listed: a parameter at its kernel default does not appear. The values in effect of the logon server are in the task instance_params."
    ],

    VERDICT: "OK when the profiles are read; never FINDINGS (information only); ERROR when a call fails."
};

// content\inactive_objs\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "inactive_objs",
    TITLE: "Inactive repository objects",
    DESCRIPTION: "Lists the inactive ABAP repository objects (table DWINACTIV) with the user who left them inactive.",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table DWINACTIV (inactive objects) with a short field list" }
    ],

    DATASETS: [
        { ID: "objects", TITLE: "Inactive objects", PRIMARY: true, COLUMNS: [
            { NAME: "TYPE", TITLE: "Object type", TYPE: "text", MEANING: "Object type in the object directory (for example CLAS, PROG, DDLS)." },
            { NAME: "NAME", TITLE: "Object name", TYPE: "text", MEANING: "Name of the object (includes and methods of a class are listed under their own names)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User who changed the object last and has not activated it." },
            { NAME: "DELETE_FLAG", TITLE: "Delete flag", TYPE: "text", MEANING: "X when the entry marks the object for deletion." }
        ] }
    ],

    ASSUMPTIONS: [
        "Table DWINACTIV lists the inactive objects of all users; it has no date, so the age of an inactive object is not known.",
        "The list is limited to 20000 rows; a result of that size is reported as incomplete."
    ],

    VERDICT: "FINDINGS when at least one inactive object is listed; OK when the table is empty; ERROR when the call fails."
};

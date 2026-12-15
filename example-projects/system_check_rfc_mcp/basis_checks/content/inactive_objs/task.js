// content\inactive_objs\task.js - DESCRIPTOR of the task (data only; the code is in run.js). Read this first.
var TASK = {
    ID: "inactive_objs",
    TITLE: "Inactive repository objects",
    DESCRIPTION: "Lists the inactive ABAP repository objects (table DWINACTIV) per object, with the parts of a class collapsed under the class, the user who left them inactive, and package, creator and creation date from the object directory (table TADIR).",

    PARAMS: [],

    FUNCTION_MODULES: [
        { NAME: "RFC_READ_TABLE", ACCESS: "read", PURPOSE: "read table DWINACTIV (inactive objects) and table TADIR (package, creator and creation date of an object) with short field lists" }
    ],

    DATASETS: [
        { ID: "context", TITLE: "Basis of this result", PRIMARY: true, COLUMNS: [
            { NAME: "ITEM", TITLE: "Item", TYPE: "text", MEANING: "Rule: how the status is decided. Assumptions and limits: what the check takes for granted and does not cover. Parameter ...: a value in effect. Time basis: the clock and zone of the times in the other datasets." },
            { NAME: "VALUE", TITLE: "Value", TYPE: "text", MEANING: "The text or value of the item." }
        ] },
        { ID: "by_user", TITLE: "Inactive objects per user", PRIMARY: true, COLUMNS: [
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User who changed the objects last and has not activated them." },
            { NAME: "OBJECTS", TITLE: "Objects", TYPE: "number", MEANING: "Number of inactive objects of the user (the parts of a class count once)." },
            { NAME: "PARTS", TITLE: "Parts", TYPE: "number", MEANING: "Number of rows in DWINACTIV of the user (every include and method of a class is a row)." },
            { NAME: "PACKAGES", TITLE: "Packages", TYPE: "text", MEANING: "Up to five packages of the objects of the user; empty when the object directory had none." },
            { NAME: "OLDEST_CREATED", TITLE: "Oldest object created", TYPE: "date", MEANING: "Creation date of the oldest object of the user (creation, not last change); empty when unknown." }
        ] },
        { ID: "objects", TITLE: "Inactive objects", PRIMARY: true, COLUMNS: [
            { NAME: "TYPE", TITLE: "Object type", TYPE: "text", MEANING: "Object type in the object directory (for example CLAS, PROG, DDLS); parts of a class are listed as CLAS." },
            { NAME: "NAME", TITLE: "Object name", TYPE: "text", MEANING: "Name of the object; for a class the class name, not the name of an include or method." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User who changed the object last and has not activated it." },
            { NAME: "PARTS", TITLE: "Parts", TYPE: "number", MEANING: "Number of rows in DWINACTIV that belong to this object." },
            { NAME: "PART_TYPES", TITLE: "Part types", TYPE: "text", MEANING: "The object types of those rows (for a class for example CLSD CPUB CPRO CPRI CINC METH)." },
            { NAME: "PACKAGE", TITLE: "Package", TYPE: "text", MEANING: "Development package of the object (TADIR-DEVCLASS); empty when the object has no entry in the object directory." },
            { NAME: "CREATED_BY", TITLE: "Created by", TYPE: "text", MEANING: "Creator of the object (TADIR-AUTHOR)." },
            { NAME: "CREATED_ON", TITLE: "Created on", TYPE: "date", MEANING: "Date the object was created (TADIR-CREATED_ON). This is not the date of the last change, which this check does not have." },
            { NAME: "DELETE_FLAG", TITLE: "Delete flag", TYPE: "text", MEANING: "X when an entry marks the object for deletion." }
        ] },
        { ID: "parts", TITLE: "Inactive object rows as the system returned them", PRIMARY: false, COLUMNS: [
            { NAME: "TYPE", TITLE: "Object type", TYPE: "text", MEANING: "Object type in the object directory (for example CLAS, PROG, DDLS, METH, CINC)." },
            { NAME: "NAME", TITLE: "Object name", TYPE: "text", MEANING: "Name of the object as DWINACTIV has it (includes and methods of a class carry the class name padded with = and a suffix)." },
            { NAME: "USER", TITLE: "User", TYPE: "text", MEANING: "User who changed the object last and has not activated it." },
            { NAME: "DELETE_FLAG", TITLE: "Delete flag", TYPE: "text", MEANING: "X when the entry marks the object for deletion." }
        ] }
    ],

    ASSUMPTIONS: [
        "Table DWINACTIV lists the inactive objects of all users; it has no date, so the age of the inactive version is not known. The creation date comes from the object directory and is the date the object was created, not changed.",
        "The types CLSD, CPUB, CPRO, CPRI, CINC, METH and CLAS are parts of a class and are collapsed under the class name; all other rows are one object each.",
        "Package, creator and creation date are looked up in table TADIR by object name only (R3TR objects, 15 names per call, at most 60 calls); an object without an entry, or a name that is not a repository object name, has them empty.",
        "The list of inactive rows is limited to 20000 rows; a result of that size is reported as incomplete."
    ],

    VERDICT: "FINDINGS when at least one inactive object is listed; OK when the table is empty; ERROR when the call fails. A failed lookup of package and date is a note, not an error."
};

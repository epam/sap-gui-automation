// Parameters of dbacockpit\run.js (transaction dbacockpit, read-only).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/ndbacockpit",
    // Key of the node of the DBA Cockpit navigation tree that is expanded first (as recorded, padded with spaces to the key length). default in this config.js, same on every system @fixed
    NAV_PARENT_KEY: "       1004-",
    // Key of the tree node whose "Task" column is double-clicked (as recorded). default in this config.js, same on every system @fixed
    NAV_TASK_KEY: "       9003",
    // {SCREEN_TITLE_TEXT} of check.js: part of the window title of the screen reached. language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    SCREEN_TITLE_TEXT: "Missing Tables and Indexes"
};

// Parameters of se80\run.js (transaction se80).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
// Prerequisite: SE80 Utilities > Settings > "Browser-Based Input Fields" must be on for the user who runs the script.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nse80",
    // Worklist type of the object selection (WIA = inactive objects). @fixed
    WORKLIST_TYPE: "WIA",
    // Name filter of the worklist: for inactive objects the user name. * = all users. @fixed
    OBJECT_FILTER: "*"
};

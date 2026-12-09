// Parameters of sysinfo\run.js (System > Status, read-only evidence of system, component, kernel and database library versions).
// A value that is the same on every system ends its comment with @fixed: /strict does not ask the system parameters for it.
// All texts below are English menu and button texts: language default: English text, same on every system (the skill assumes an English logon). @fixed
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field; /n = SAP Easy Access, where the System menu exists.
    TRANSACTION: "/n",
    // Text of the System menu in the menu bar (the position of the menu differs per screen, so it is found by its text). language default @fixed
    SYSTEM_MENU_TEXT: "System",
    // Text of the entry in the System menu that opens the status dialog. language default @fixed
    STATUS_ITEM_TEXT: "Status"
};

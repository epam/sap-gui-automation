// Parameters of sm58\run.js (transaction sm58).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm58",
    // Display period from, user date format (field ZEITRAUM-LOW). Empty = no lower date limit. default in this config.js, same on every system @fixed
    TRFC_DATE_FROM: "",
    // Display period to, user date format (field ZEITRAUM-HIGH). Empty = no upper date limit. default in this config.js, same on every system @fixed
    TRFC_DATE_TO: "",
    // User name filter (field BENUTZER-LOW). * = all users. default in this config.js, same on every system @fixed
    USER_NAME: "*",
    // tRFC function filter (field FUNCTION-LOW). * = all functions. default in this config.js, same on every system @fixed
    FUNCTION_NAME: "*",
    // tRFC destination filter (field DEST-LOW). * = all destinations. default in this config.js, same on every system @fixed
    DESTINATION: "*",
    // tRFC status filter (field STATUS-LOW). * = all statuses. default in this config.js, same on every system @fixed
    TRFC_STATUS: "*",
    // {FAILED_TEXT} of check.js: the label of the failed-entries counter in the list header. language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    FAILED_TEXT: "Number of failed entries",
    // {EMPTY_LIST_TEXT} of check.js: the text the list shows when nothing was selected. language default: English text of the standard SAP message, same on every system (the skill assumes an English logon). Not yet seen on the sandbox for SM58: confirm on the first empty result. @fixed
    EMPTY_LIST_TEXT: "Nothing was selected."
};

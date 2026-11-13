// Parameters of sm58\run.js (transaction sm58).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm58",
    // Display period from, user date format (field ZEITRAUM-LOW). Empty = no lower date limit. @fixed
    TRFC_DATE_FROM: "",
    // Display period to, user date format (field ZEITRAUM-HIGH). Empty = no upper date limit. @fixed
    TRFC_DATE_TO: "",
    // User name filter (field BENUTZER-LOW). * = all users. @fixed
    USER_NAME: "*",
    // tRFC function filter (field FUNCTION-LOW). * = all functions. @fixed
    FUNCTION_NAME: "*",
    // tRFC destination filter (field DEST-LOW). * = all destinations. @fixed
    DESTINATION: "*",
    // tRFC status filter (field STATUS-LOW). * = all statuses. @fixed
    TRFC_STATUS: "*"
};

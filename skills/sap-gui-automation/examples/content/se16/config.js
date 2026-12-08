// Parameters of se16\run.js (transaction se16).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nse16",
    // Table to display (field DATABROWSE-TABLENAME). HTTPURLLOC = HTTP URL locations (the checklist writes HTTPURLOC, which is not a table). @fixed
    TABLE_NAME: "HTTPURLLOC"
};

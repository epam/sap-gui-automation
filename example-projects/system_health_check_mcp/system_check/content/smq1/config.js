// Parameters of smq1\run.js (transaction smq1).
// A value that is the same on every system (for example * = all users) ends its comment with @fixed: /strict does not ask the system parameters for it.
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsmq1",
    // Client filter of the queues (field CLIENT). * = all clients. default in this config.js, same on every system @fixed
    QUEUE_CLIENT: "*",
    // Queue name filter (field QNAME). * = all queues. default in this config.js, same on every system @fixed
    QUEUE_NAME: "*",
    // Queue destination filter (field QDEST). * = all destinations. default in this config.js, same on every system @fixed
    QUEUE_DEST: "*",
    // {EMPTY_LIST_TEXT} of check.js: the text the list shows when nothing was selected. language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    EMPTY_LIST_TEXT: "Nothing was selected."
};

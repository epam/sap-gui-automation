// Parameters of strust\run.js (transaction strust).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nstrust",
    // Width in pixels of the PSE tree pane on the left (docker of wnd[0]/shellcont). SAP's default pane cuts the node text before the marker "(Expiring)", so the
    // screenshot could not show it; this widens the pane for the session only. Lower it for a small monitor. default in this config.js, same on every system @fixed
    TREE_WIDTH: 700,
    // {PSE_EXPIRING_TEXT} of check.js: the marker text SAP adds to the node of a PSE that is about to expire.
    // language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    PSE_EXPIRING_TEXT: "(Expiring)",
    // {STATUS_OK_TEXT} of check.js: the tooltip (the meaning of the green square) of an instance entry whose PSE is fine.
    // language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    STATUS_OK_TEXT: "Local PSE OK",
    // {STATUS_SYSTEM_PSE_TEXT} of check.js: the tooltip of the entry that only points to the system PSE (SSF Logon Ticket).
    // language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    STATUS_SYSTEM_PSE_TEXT: "Selected entry is the system PSE"
};

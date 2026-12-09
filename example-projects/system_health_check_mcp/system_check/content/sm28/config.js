// Parameters of sm28\run.js (transaction sm28).
var CONFIG = {
    // SAP GUI connection index (0 = first open connection).
    CONNECTION_INDEX: 0,
    // SAP GUI session index inside the connection (0 = first session).
    SESSION_INDEX: 0,
    // Transaction entered in the command field (/n prefix = works from any screen).
    TRANSACTION: "/nsm28",
    // {OK_TEXT} of check.js: the text the initial consistency check shows when it found nothing. language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon). @fixed
    OK_TEXT: "no errors reported"
};

// sm12\check.js - assertions of the step. POST judges the screen this step ended on. The action on pass/fail is set in scenario.js.
// Placeholders used (kind):
//   {LOCK_CLIENT}  default in this config.js, same on every system (declared in sm12\config.js, @fixed)
var CHECK = {
    POST: {
        label: "sm12: no locks",
        expect: [
            { field: "ENQ_LOCK_FILTER-CLIENT", equals: "{LOCK_CLIENT}", label: "right screen: SM12 client filter" },
            { gridRows: {}, equals: 0, ifNoGrid: "zero", label: "locks in the lock table" }
        ]
    }
};

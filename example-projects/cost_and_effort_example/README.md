# Cost and effort example: generating SAP GUI automations with the skill

> **Scope: an estimate based on one part of this repository, not on all of it.** The measurements cover the research that produced the `sap-gui-automation` skill, up to a snapshot taken on 13 November 2026:
>
> | | Included in the measurements | Not included |
> |---|---|---|
> | Skill | `sap-gui-automation`, as of commit `33fba27` (the history of `skills/sap-gui-automation` has it) | `sap-rfc-automation` |
> | Engine | versions 2.0 to **2.10** | 2.11 (screenshots as PNG), 2.12 (one-write run summary, log write retry) and the changes made after a client roll-out |
> | Example projects | `rz10_profile_parameter` and `system_check` (the two worked examples of the research) | `system_health_check`, `system_check_rfc` |
>
> The repository has grown since, so the figures below say nothing about the cost of the later engine versions, examples or the RFC skill.

> **These are AI-generated estimations, but they are based on real statistics.** Claude Code collected the figures of the research from CodeMie analytics and calculated the estimates with a simple model whose assumptions are stated below. The research figures are measured; the estimates are not measurements. Read "How far to trust these numbers" before quoting any figure, and "How exactly this was calculated" at the bottom to check every number.

This folder answers three questions for a team that wants to use the [sap-gui-automation skill](../../skills/sap-gui-automation): **what did the research that produced the skill cost**, **what does it cost a user to record and test a script with the finished skill**, and **what does it cost to adjust the engine for a specific bug**.

## 1. The research in steps

The work was done by one person with Claude Code, on one virtual machine used for nothing else, against a SAP sandbox system. In order, roughly:

1. **First experiments with recordings.** SAP GUI recordings were turned into reusable scripts: split by transaction, parametrized, run, and checked by reading the screen dump. A small runner grew out of this; it became the engine.
2. **Engine, content and system parameters.** The engine learned to keep the procedure identical on every system and to move only the values that really differ per system into a separate place. It also learned to judge a screen (checks), to run steps in order (a scenario) and to keep evidence (screenshots, screen dumps, logs). The engine went through ten versions, 2.0 to 2.10, and about 130 runs on the sandbox were logged along the way.
3. **A realistic checklist as a test.** A checklist of about 30 items from a system copy was worked through: sorted into easy, medium and hard, built from scratch where the screens only display data, and reported on.
4. **Two worked examples.** One changes data (a parameter added to every profile of a system, with a list passed between steps and a rule for what happens when one item fails). One is read-only (a nine-step system check with a report).
5. **The skill.** The coaching flow around the engine was written down: what Claude Code does when a user brings a recording, the templates, the reference documents. It was published on 13 November.
6. **Hardening after real use.** Checks became restrictive and their assumptions are shown to the user; a list read from one screen can be used by the check of a later step; a tree can be judged by the status of each node (engine 2.9 and 2.10); the skill assumes an English SAP GUI; the report became one list; publishing an example became a task for Claude Code.
7. **This analysis** of the statistics and the estimates.

## 2. Summary of the research (measured)

| Measure | Value |
|---|---|
| Spend in the budget period | **$94.26** of a $120 monthly budget (78.6%) |
| Sessions with the assistant | 14 |
| Prompts (user messages) | 226 (about 16 per session) |
| Tool calls (what the assistant did) | 2,142 (about 9.5 per prompt) |
| Active days | 5 |
| Model | Sonnet class, 99.4% of the model calls |
| **Cost per prompt** | **$0.42** |
| **Cost per tool call** | **$0.044** |

All the coding with the assistant is in these figures. The machine also holds other folders with manual test runs of the generated scripts (no AI session); they are not part of them. The figures are a snapshot of CodeMie analytics taken on 2026-11-13 at 20:02 UTC; the last working session was still running, so the final numbers are slightly higher.

The unit costs include everything the research did: building the skill and the engine, two examples, the documentation and the publishing. They are therefore an upper reference for a user, not a price list.

## 3. Estimate 1: a user records and tests a script

What a user does: records a flow on a sandbox with the SAP GUI recorder, hands the recording to Claude Code with the skill, answers a few questions about parameters, and tests the result on the sandbox.

| What the user ends up with | Prompts (assumed) | Estimated cost (USD) |
|---|---|---|
| An evidence-only step: a screen opened, screenshot and dump kept for a person to judge | 2 - 4 | 0.4 - 1.7 |
| A read-only step with a selection screen: filters, Execute, result as evidence | 3 - 6 | 0.6 - 2.5 |
| One recorded transaction made reusable: split, parametrized, tested | 4 - 8 | 0.8 - 3.3 |
| A step with an automatic check, built from the real dump and tested both ways | 5 - 10 | 1.0 - 4.2 |
| A recorded change of data with a loop over a list, read-back and a failure policy, tested on the sandbox | 20 - 40 | 4.2 - 16.7 |
| A complete scenario of about nine steps with a report | 25 - 50 | 5.2 - 20.9 |

Reading the table: a simple read-only step costs about a dollar or two, a complete scenario a few tens of dollars at most. A step that changes data costs more, because it needs sandbox runs, a recovery routine and a decision about failures. Running the finished script costs nothing: it is plain Windows Script Host, with no AI and no tokens.

## 4. Estimate 2: an engine adjustment for a specific bug

What happens: a script cannot be built or judged because the engine misses something. Claude Code finds the cause on the sandbox, changes the engine, tests it offline against saved screen dumps in both directions, confirms it with one real run, updates the documentation and examples, and publishes the new engine version.

| Kind of adjustment | Example from the research | Tool calls | Estimated cost (USD) |
|---|---|---|---|
| A missing assertion form or placeholder behaviour: a few lines in one engine library | A list read from one screen could not be used as "any of these values" in a check (engine 2.9) | 30 - 55 (counted) | 1.3 - 2.4 |
| The screen dump does not read something: a property or a control | The status of a tree node was only a tooltip, so a red or green icon could not be judged (engine 2.10) | 55 - 95 (counted) | 2.4 - 4.2 |
| The runner itself: parameter layers, messages before a run, how a step is started, popups | none in the research as a separate change | 100 - 180 (assumed) | 4.4 - 7.9 |
| A new engine feature across the runner, the checks, the dump, the documentation and the examples | none in the research as a separate change | 180 - 350 (assumed) | 7.9 - 15.4 |
| Added to each adjustment: every project that carries its own copy of the engine gets the new engine, is validated and, if it is an example, re-tested | | 5 - 10 per project (assumed) | 0.2 - 0.4 per project |

Reading the table: an adjustment for a specific, well-understood bug costs a few dollars. The expensive part is not the code change but the checking around it: tests, one run on the sandbox, documentation and the copies of the engine.

## How far to trust these numbers

- **The $94.26 is the real spend; the profile's own cost is not used.** CodeMie's per-user profile shows only $15.96 for the same period and flags it as partial. The budget counter (the billed spend of the account in the current budget period, which resets every month) is used instead. It is assumed to come entirely from this research, because the machine and the account were used for nothing else.
- **No token counts.** The platform-wide analytics (models, tools, per-day activity, token usage) returned no rows for this account, so every unit cost is per prompt or per tool call, not per token. If the price of a model changes, the per-prompt and per-call figures change with it.
- **The research includes work a user never does:** building and revising the skill and the engine, two worked examples, documentation, publishing, and long sessions with large contexts. That is why estimate 1 applies a factor of 0.5 to 1.0 to the research average.
- **The prompts per script in estimate 1 are assumptions, not measurements.** They follow the stages the skill runs (intake, triage, build, run, verify). Replace them with your own once a team has used the skill; the estimate scales linearly with them.
- **The tool calls of the first two rows in estimate 2 were counted from the working session and rounded outwards;** the last two rows and the per-project add-on are assumptions. Counting from memory of a long session is not exact, so treat the ranges as orders of magnitude.
- **Not included:** the person's time, SAP sandbox time, licences, and the review of a generated script before it runs on a real system.

## How exactly this was calculated

**1. Where the numbers come from.** Claude Code ran the CodeMie analytics command line for one user and saved three things to a local folder that is not part of this repository, because it contains names and addresses:
- the *CLI profile* of the user: sessions, prompts, tool calls, active days and the tool and model usage. It was requested for the last 30 days, the last 60 days and the last year; all three windows returned the same session, prompt and call counts (14, 226, 2,142), so the whole activity lies within the last 30 days;
- the *personal budget counter*: the spend of the account in the current budget period (from 1 November, reset on 1 December) and the monthly limit of $120;
- the other platform-wide reports (models, tools, tokens, per-day activity). They returned no rows for this account, so nothing from them is used.

Only aggregated figures were copied here. No names, addresses, folder names or credentials are published. The overview of the research steps comes from the history of the skill repository and from the logs of the sandbox runs (the version of the engine is written at the start of every log).

**2. The research figures.** They are copied from the profile and the budget counter. The share of the budget is 94.26 / 120 = 78.6%. The share of the Sonnet class is 2,198 / (2,198 + 14) = 99.4% of the model calls. The prompts per session are 226 / 14 = 16.1; the tool calls per prompt are 2,142 / 226 = 9.5.

**3. Which cost is used, and why.** The profile reports $15.96 and marks the cost as partial: it only covers the sessions for which the platform could attach a cost. The budget counter reports $94.26, the amount the account was really billed. The estimates use the budget counter. This makes the unit costs about six times higher than the profile would give, which errs on the side of a higher estimate.

**4. The unit costs.** Each is the spend divided by a measure from the profile:
- per prompt: 94.26 / 226 = 0.417, shown as $0.42;
- per tool call: 94.26 / 2,142 = 0.044.

**5. Estimate 1.** For each script the cost is `prompts x 0.417 x factor`:
- the *low end* takes the lower number of prompts and the factor 0.5;
- the *high end* takes the higher number of prompts and the factor 1.0;
- results are rounded to one decimal.

Worked example, the complete scenario: low end 25 x 0.417 x 0.5 = 5.2; high end 50 x 0.417 x 1.0 = 20.9. The step with an automatic check: low end 5 x 0.417 x 0.5 = 1.0; high end 10 x 0.417 x 1.0 = 4.2.

The two assumptions that drive every number in this estimate:
- *The factor.* The research average includes long sessions with large contexts and a great deal of rework while the skill itself was being built. A user who starts from a finished skill works in shorter, more focused sessions, so the price per prompt should be lower; 0.5 is the assumed lower bound and 1.0 (the research average) the upper bound. Nothing in the statistics proves 0.5: it is a judgement.
- *The prompts per script.* They were estimated from the stages that the skill runs for each kind of script: intake and a short question round, one build, one or two runs against the sandbox, reading the result, and one correction. A step that changes data needs many more, because it also needs a decision about failures, a recovery routine and several sandbox runs.

**6. Estimate 2.** For each adjustment the cost is `tool calls x 0.044`, rounded to one decimal; no factor is applied, because the tool calls are the actual work of an adjustment, not a count of questions to the user. Worked example, a missing assertion form: 30 x 0.044 = 1.3 at the low end and 55 x 0.044 = 2.4 at the high end. A tree status: 55 x 0.044 = 2.4 and 95 x 0.044 = 4.2. The per-project add-on is 5 x 0.044 = 0.2 to 10 x 0.044 = 0.4. The tool calls of the first two rows are the calls spent on the two engine adjustments of the research (2.9 and 2.10): reading the code, the change, the offline tests, one run on the sandbox, the documentation, the examples and the copies of the engine; they were counted from the working session and rounded outwards. The other rows were scaled from them for larger changes, with no measurement behind them.

**7. How to refresh or correct the figures.** Ask Claude Code to repeat the analytics collection and recompute this folder. To use your own experience, replace the prompts per script (estimate 1) or the tool calls (estimate 2); every other number follows from them.

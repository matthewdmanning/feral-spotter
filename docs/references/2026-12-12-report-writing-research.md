# Report writing for low reader effort

Research for the shape of agent reports to the user. Done 2026-12-12.

## Finding

Put the answer first. Keep each claim next to its proof. Rank items by
priority. Make the reply one easy step.

## Sources

### Writing for Busy Readers (Rogers and Lasky-Fink, 2023)

Six principles, from the book's checklist (p. 23):

| Principle                         | Sub-points                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Less is more                      | Use fewer words. Include fewer ideas. Make fewer requests.                                                                                                                |
| Make reading easy                 | Use short and common words. Write straightforward sentences. Write shorter sentences.                                                                                      |
| Design for easy navigation        | Make key information immediately visible. Separate distinct ideas. Place related ideas together. Order ideas by priority. Include headings. Consider using visuals.       |
| Use enough formatting but no more | Match formatting to readers' expectations. Highlight, bold or underline the most important ideas. Limit your formatting.                                                 |
| Tell readers why they should care | Emphasize what readers value ("So what?"). Emphasize which readers should care ("Why me?").                                                                               |
| Make responding easy              | Simplify the steps required to act. Organize key information needed for action. Minimize the amount of attention required.                                               |

Source: [six-principles checklist (PDF)](https://www.mma.org/wp-content/uploads/2026/01/Writing-for-Busy-Readers-6-Principles.pdf).

### Status-report guides

- Answer the reader's question in the first line ("Are we on track?").
- Make each request specific: the choice, why it matters, who decides, by when.
- Give the big picture first and the detail after it.
- Main point first: readers decide in seconds whether to read on, and they
  remember what comes first.

Sources: [PMI](https://www.pmi.org/learning/library/2019/04/07/15/03/anatomy-highly-effective-status-report-2198),
[Plane](https://plane.so/blog/project-status-report-how-to-write-one-and-what-to-include),
[OpenClassrooms](https://openclassrooms.com/en/courses/9113921-adapt-your-professional-writing-for-persuasion/9113993-structure-for-the-reader).

### Coding-agent reports

- Report the result, not the steps taken.
- State how far each claim was checked: changed, compiled, tested or driven.
- A long investigation can still end in a six-line report.

Source: [AI IDE List](https://aiidelist.com/blog/make-ai-coding-agents-explain-code-clearly).
Practitioner guidance, not a standard.

## Failure seen in this session

A report used sections by type: Results, Solution, Evidence, Not verified,
Decisions. That split each claim from its proof. It breaks "place related
ideas together" and "order ideas by priority".

## Proposed shape

1. **Answer:** one sentence that answers the request.
2. **Points that change the reader's view:** ranked. Each point carries its
   proof and how far it was checked, on the same line.
3. **Your call:** at most three questions, each with a recommendation, each
   answerable with yes or no.

Leave out anything that does not change a decision.

## Open conflict

The user's global instructions put decisions last. The status-report guides
put requests near the top. The proposed shape keeps decisions last. The user
has not chosen the shape yet.

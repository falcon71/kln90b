---
name: changelog
description: Use when the maintainer types /changelog with a revision or tag, to get the user-facing changelog of everything since that revision.
argument-hint: <revision-or-tag>
disable-model-invocation: true
---

# Changelog since a revision

Base revision: `$ARGUMENTS`

The changelog compares two states of the unit: the base revision and `HEAD`. A user who had the base and now gets
`HEAD` reads it. Whatever happened in between and left no difference between the two is not in it.

If the base revision is empty or `git rev-parse --verify "<base>^{commit}"` fails, stop and ask for it. Do not guess a
tag.

## Steps

1. **List.** `git log --reverse --no-merges --format='%h %s' <base>..HEAD`. Group the commits by the issue number in
   their subject (`fixes #NN`, `references #NN`, `(#NN)`). A commit without a number is its own group.
2. **Keep what ships.** A group stays only if one of its commits changes the behavior of the package the user installs
   (`kln90b/src/`, `kln90b/resources/` and the parts of `klncore/src/` the KLN 90B uses; before the monorepo of
   2026-12-03 these were `kln90b/` and `resources/` in the repository root). The KLN 89B (`kln89/`) is a different
   package with its own changelog. Where the subject does not say, look at `git show --stat <hash>`. Out go: designs,
   plans, specs, records, docs and the README, tests and pins, CI and build, the version bump, and code moves that
   change no behavior. A pin (`references #NN pin …`) without a `fixes #NN` in the range is an open bug, not a change.
3. **Check every bug fix against the base.** The entry stays only if the bug can happen in the base revision. Evidence
   is one of: the issue was filed before the date of the base commit, the faulty code is in
   `git show <base>:<file>`, or the issue names the commit or issue that caused the bug and that one is outside the
   range. An issue filed after the base proves nothing either way, because old bugs are found late: check the code.
   A fix of something that first appeared in the range has no entry, and the file does not list its issue number; the
   entry of the feature, or of the earlier fix it corrects, describes the result at `HEAD`.
4. **Read the issue** (GitHub MCP `issue_read`, `falcon71/kln90b`, read-only) whenever the subject does not tell you
   what the user sees, how likely a user is to meet it, or what step 3 asks.
5. **Merge** groups into one entry when one clause can say what they have in common: the issues that build one
   feature, the same problem on several pages, small fixes of one page or one field. A feature a user would look for
   under a name of its own keeps its own entry, even when it was built on another feature of the range. An issue
   that brought two unrelated visible changes gets two entries, each with its number.
6. **Write and rank** the entries as below.
7. **Save** to `changelog-since-<base>.md` in the session's scratchpad directory, with any character a file name
   cannot hold replaced by `-`. Tell the maintainer the full path, then list in your reply, one line each, the
   `fixes` commits dropped in steps 2 and 3 and the merges of step 5, so they can be checked. That list is not part
   of the file.

## An entry

One change the user sees, in **at most 15 words**: what now happens, or what no longer goes wrong. One clause, no
semicolon, no period at the end, then the issue numbers in parentheses. A merged entry names what its parts have in
common. Details that do not fit are left out: the issue numbers lead to them.

The words are the ones a pilot reads on the unit's screen or in the Pilot's Guide (page names, key names, messages).
Nothing from the code: no SimVar, LVar, class or file names, no implementation terms. A change only aircraft
developers see starts with `Aircraft developers:` and may name the panel.xml key or LVar.

```markdown
<!-- Too long, two changes, code words -->
- The unit now computes its own GPS solution with RAIM, so it shows the real unit's integrity messages, can refuse
  to activate an approach without integrity, and lights the integrity annunciator when RAIM is unavailable (#453).

<!-- One visible change, short -->
- The unit now loses RAIM and refuses an approach when the satellite geometry is poor (#453)
```

## The file

```markdown
# Changes since <base>

- Entry text (#12, #34)
- Entry text of a commit without an issue
```

One flat list, no sections, no version number, nothing after the list.

## Rank

Sort by how much users of `HEAD` care, most first. Place each entry in a tier, then order inside the tier the same
way, with what every user gets ahead of what they have to turn on. An `Aircraft developers:` entry is ranked by what
it costs them: tier 1 if existing aircraft must change, tier 4 if it only adds an option.

| Tier | What belongs here |
|------|-------------------|
| 1 | Changes the behavior of the whole unit, or a new feature |
| 2 | A fix or change most users meet on a normal flight |
| 3 | A fix on one page or in one function that some users meet |
| 4 | Needs an unusual setup or sequence, or is cosmetic |
| 5 | Nearly impossible to produce |

Then move up one tier every entry whose new behavior a user could report as a bug or a regression: the unit now
refuses an action, no longer offers or loads something, or shows a message or state they have not seen before. A
correction of plainly wrong output is not moved. Inside a tier the moved entries go first.
